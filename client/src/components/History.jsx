// Everything that happened to this artwork, from the tamper-evident audit trail.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { ACTIONS, BLOCK_REASONS, dateTime, duration } from '../format.js';
import { ROLE_LABELS } from '../auth.jsx';
import { humanType } from './CheckPanel.jsx';

export function describe(e) {
  const d = e.data ?? {};
  switch (e.action) {
    case 'VERSION_UPLOADED': return `v${d.version} (${d.file})${d.note ? `: ${d.note}` : ''}`;
    case 'CHECK_COMPLETED': return `v${d.version}: ${d.errorTypes?.length ? `${d.errorTypes.length} issue${d.errorTypes.length === 1 ? '' : 's'} (${d.errorTypes.map(humanType).join(', ')})` : 'no issues'}${d.productDetected ? `. Product detected: ${d.product}` : ''}`;
    case 'CHECK_FAILED': return `v${d.version}: ${d.error}`;
    case 'STEP_APPROVED': return `v${d.version}, step ${d.step}, after ${duration(d.waitedMs)}${d.comment ? `: “${d.comment}”` : ''}`;
    case 'VERSION_REJECTED': return `v${d.version}, step ${d.step}: “${d.comment}”`;
    case 'READY_TO_PRINT': return `v${d.version} approved by all five roles`;
    case 'VERSION_SUPERSEDED': return `v${d.version} replaced by v${d.replacedBy}`;
    case 'READY_VERSION_REPLACED': return `v${d.version} replaced by v${d.replacedBy} as the print version`;
    case 'DECISION_BLOCKED': return `v${d.version}: tried to ${d.attempted}; refused (${BLOCK_REASONS[d.reason] ?? d.reason})`;
    case 'CHECK_RERUN_REQUESTED': return `v${d.version}`;
    case 'ARTWORK_CREATED': return `${d.code}${d.product ? ` for ${d.product}` : ''}`;
    default: return '';
  }
}

export default function History({ artworkId, refreshKey }) {
  const [events, setEvents] = useState(null);
  useEffect(() => { api.artworkAudit(artworkId).then((r) => setEvents(r.events)).catch(() => setEvents([])); }, [artworkId, refreshKey]);

  return (
    <section className="sheet">
      <div className="sheet-head"><h2>History</h2><span className="muted small">Every entry is sealed to the one before it</span></div>
      {!events ? <p className="muted">Loading…</p> : (
        <table className="table">
          <thead><tr><th>When</th><th>Who</th><th>What happened</th><th>Details</th><th title="Each entry's hash includes the previous one">Seal</th></tr></thead>
          <tbody>
            {[...events].reverse().map((e) => (
              <tr key={e.seq} className={e.action === 'DECISION_BLOCKED' ? 'blocked' : ''}>
                <td className="nowrap">{dateTime(e.at)}</td>
                <td>{e.actor?.name}<div className="sub">{ROLE_LABELS[e.actor?.role] ?? 'System'}</div></td>
                <td className="nowrap">{ACTIONS[e.action] ?? e.action}</td>
                <td>{describe(e)}</td>
                <td className="code muted" title={e.hash}>{e.hash.slice(0, 8)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
