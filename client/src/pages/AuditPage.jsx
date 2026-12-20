// The whole audit trail, plus a live verification of the hash chain.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { ACTIONS, dateTime } from '../format.js';
import { ROLE_LABELS } from '../auth.jsx';
import { describe } from '../components/History.jsx';

export default function AuditPage() {
  const [events, setEvents] = useState(null);
  const [verify, setVerify] = useState(null);
  const [checking, setChecking] = useState(false);

  async function runVerify() {
    setChecking(true);
    try { setVerify(await api.verifyAudit()); } catch (e) { setVerify({ error: e.message }); } finally { setChecking(false); }
  }

  useEffect(() => {
    api.audit(300).then((r) => setEvents(r.events)).catch(() => setEvents([]));
    runVerify();
  }, []);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Audit trail</h1>
          <p className="muted">Every upload, check and decision, in order. Each entry is sealed with a hash of the one before it, so any later edit or deletion is detected.</p>
        </div>
        <button className="btn ghost" onClick={runVerify} disabled={checking}>{checking ? 'Verifying…' : 'Verify now'}</button>
      </div>

      {verify && !verify.error && (
        verify.valid ? (
          <div className="alert green">
            <strong>✓ Audit trail intact.</strong> All {verify.checkedEvents} entries and {verify.checkedDecisions} approval records verified at {dateTime(verify.verifiedAt)}.
            <span className="mono small muted"> Latest hash {verify.headHash.slice(0, 16)}…</span>
          </div>
        ) : (
          <div className="alert red">
            <strong>✕ Tampering detected.</strong> The records below were changed outside the app:
            <ul>{verify.problems.map((p, i) => <li key={i}>{p.issue}</li>)}</ul>
          </div>
        )
      )}
      {verify?.error && <div className="alert red">{verify.error}</div>}

      <div className="card flush">
        {!events ? <p className="muted pad">Loading…</p> : (
          <table className="table">
            <thead><tr><th>#</th><th>When</th><th>Who</th><th>What</th><th>Details</th><th>Hash</th></tr></thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.seq} className={e.action === 'DECISION_BLOCKED' ? 'blocked' : ''}>
                  <td className="mono">{e.seq}</td>
                  <td className="nowrap">{dateTime(e.at)}</td>
                  <td>{e.actor?.name}<div className="muted small">{ROLE_LABELS[e.actor?.role] ?? 'System'}</div></td>
                  <td className="nowrap">{e.artworkId ? <Link to={`/artworks/${e.artworkId}`}>{ACTIONS[e.action] ?? e.action}</Link> : (ACTIONS[e.action] ?? e.action)}</td>
                  <td>{describe(e)}</td>
                  <td className="mono muted small" title={`hash ${e.hash}\nprev ${e.prevHash}`}>{e.hash.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
