// Approve / reject for whoever's turn it is. Everyone else is told who it's waiting on and why they
// can't act. The server enforces every rule again; this only explains it up front.
import { useState } from 'react';
import { api } from '../api.js';
import { ROLE_LABELS, STEPS } from '../auth.jsx';

// How to name whoever holds each step in a sentence: "Waiting on the brand manager".
const WHO = {
  design_lead: 'the design lead',
  brand_manager: 'the brand manager',
  regulatory: 'regulatory',
  quality: 'quality',
  print_vendor: 'the print vendor',
};

export default function DecisionBox({ version, user, onDone }) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const w = version.workflow;

  if (w.status !== 'in_review') {
    const msg = {
      approved: 'All five sign-offs are complete. This version is approved for print.',
      rejected: 'Sent back to design. A new version restarts sign-off at step 1.',
      superseded: 'A newer version replaced this one.',
    }[w.status];
    return <p className="decision-note">{msg}</p>;
  }

  const stepRole = STEPS[w.currentStep];
  const myTurn = user.role === stepRole;
  const isUploader = version.uploadedBy?.id === user.id;
  const checkPending = version.check.status === 'pending';
  const hasFindings = version.check.status === 'failed' || version.check.result === 'FAIL';

  if (!myTurn) {
    const mine = STEPS.indexOf(user.role);
    return (
      <p className="decision-note">
        Waiting on {WHO[stepRole]} (step {w.currentStep + 1} of 5).
        {mine >= 0 ? ` You sign off at step ${mine + 1}.` : ' Designers upload; they don’t sign off.'}
      </p>
    );
  }
  if (isUploader) {
    return <div className="alert amber">You uploaded this version, so another {ROLE_LABELS[stepRole].toLowerCase()} has to sign it off.</div>;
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
      <label htmlFor="decision-note" className="decision-title">Your sign-off, step {w.currentStep + 1}: {ROLE_LABELS[stepRole]}</label>
      {hasFindings && <p className="decision-warn">The check found problems on this version. To approve it anyway, say why in your note.</p>}
      <textarea
        id="decision-note"
        rows={3}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder={hasFindings ? 'Why approve despite the findings, or what should design fix?' : 'Note for design (required if you send it back)'}
      />
      {error && <div className="alert red">{error}</div>}
      <div className="row gap">
        <button className="btn primary" onClick={() => decide('approve')} disabled={!!busy || checkPending} title={checkPending ? 'Available when the check finishes' : ''}>
          {busy === 'approve' ? 'Approving…' : 'Approve'}
        </button>
        <button className="btn danger" onClick={() => decide('reject')} disabled={!!busy}>{busy === 'reject' ? 'Sending back…' : 'Send back to design'}</button>
        {checkPending && <span className="muted small">Approve is available when the check finishes.</span>}
      </div>
    </div>
  );
}
