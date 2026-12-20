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
          <p className="lede">Every upload, check and sign-off, in order. Each entry is sealed with a fingerprint of the one before it, so editing or deleting any past entry breaks the seal.</p>
        </div>
        <button className="btn quiet" onClick={runVerify} disabled={checking}>{checking ? 'Checking the seals…' : 'Check the seals again'}</button>
      </div>

      {verify && !verify.error && (
        verify.valid ? (
          <div className="alert green">
            <strong>Intact.</strong> All {verify.checkedEvents} entries and {verify.checkedDecisions} sign-off records match their seals, checked {dateTime(verify.verifiedAt)}.
          </div>
        ) : (
          <div className="alert red">
            <strong>Tampering detected.</strong> These records were changed outside the app:
            <ul>{verify.problems.map((p, i) => <li key={i}>{p.issue}</li>)}</ul>
          </div>
        )
      )}
      {verify?.error && <div className="alert red">{verify.error}</div>}

      <div className="sheet flush">
        {!events ? <p className="muted pad">Loading…</p> : (
          <table className="table">
            <thead><tr><th>Entry</th><th>When</th><th>Who</th><th>What happened</th><th>Details</th><th>Seal</th></tr></thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.seq} className={e.action === 'DECISION_BLOCKED' ? 'blocked' : ''}>
                  <td className="num">{e.seq}</td>
                  <td className="nowrap">{dateTime(e.at)}</td>
                  <td>{e.actor?.name}<div className="sub">{ROLE_LABELS[e.actor?.role] ?? 'System'}</div></td>
                  <td className="nowrap">{e.artworkId ? <Link to={`/artworks/${e.artworkId}`}>{ACTIONS[e.action] ?? e.action}</Link> : (ACTIONS[e.action] ?? e.action)}</td>
                  <td>{describe(e)}</td>
                  <td className="code muted" title={`This entry ${e.hash}\nPrevious ${e.prevHash}`}>{e.hash.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
