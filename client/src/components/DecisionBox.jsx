// Approve / reject for whoever's turn it is. Everyone else sees who the version is waiting on and why
// they can't act. The server enforces every rule again; this only explains it up front.
import { useState } from 'react';
import { api } from '../api.js';
import { ROLE_LABELS, STEPS } from '../auth.jsx';

export default function DecisionBox({ artwork, version, user, onDone }) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const w = version.workflow;

  if (w.status !== 'in_review') {
    const msg = {
      approved: 'All five approvals are complete. This version is ready to print.',
      rejected: 'Rejected. Design needs to upload a new version, which restarts approvals at step 1.',
      superseded: 'A newer version replaced this one.',
    }[w.status];
    return <p className="muted small decision-note">{msg}</p>;
  }

  const stepRole = STEPS[w.currentStep];
  const myTurn = user.role === stepRole;
  const isUploader = version.uploadedBy?.id === user.id;
  const checkPending = version.check.status === 'pending';
  const hasFindings = version.check.status === 'failed' || version.check.result === 'FAIL';

  if (!myTurn) {
    return <p className="muted small decision-note">Waiting on <strong>{ROLE_LABELS[stepRole]}</strong> (step {w.currentStep + 1} of 5). {STEPS.includes(user.role) ? `You act at step ${STEPS.indexOf(user.role) + 1}.` : ''}</p>;
  }
  if (isUploader) {
    return <div className="alert amber">You uploaded this version, so you can't approve it. Another {ROLE_LABELS[stepRole].toLowerCase()} must review it.</div>;
  }

  async function decide(decision) {
    setBusy(decision);
    setError('');
    try {
      await api.decide(version.id, decision, comment);
      setComment('');
      await onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="decision">
      <div className="strong">Your review: step {w.currentStep + 1} of 5 ({ROLE_LABELS[stepRole]})</div>
      {hasFindings && <div className="alert amber small">The automated check found problems. To approve anyway, explain why in the comment.</div>}
      <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={hasFindings ? 'Required: why approve despite the findings? Or what should design fix?' : 'Comment (required to reject)'} />
      {error && <div className="alert red">{error}</div>}
      <div className="row gap">
        <button className="btn primary" onClick={() => decide('approve')} disabled={!!busy || checkPending} title={checkPending ? 'Wait for the automated check' : ''}>
          {busy === 'approve' ? 'Approving…' : 'Approve'}
        </button>
        <button className="btn danger" onClick={() => decide('reject')} disabled={!!busy}>{busy === 'reject' ? 'Rejecting…' : 'Reject and send back'}</button>
      </div>
      {checkPending && <div className="muted small">Approve unlocks when the automated check finishes.</div>}
      <div className="muted small">Artwork {artwork.code} · v{version.number}</div>
    </div>
  );
}
