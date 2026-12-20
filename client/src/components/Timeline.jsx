// The five approval steps for one version: who decided, when, how long it waited, and their comment.
import { duration, dateTime } from '../format.js';

const ICON = { approved: '✓', rejected: '✕', waiting: '…', not_reached: '' };

export default function Timeline({ version }) {
  return (
    <ol className="timeline">
      {version.timeline.map((s) => (
        <li key={s.step} className={`step ${s.state}`}>
          <span className="step-icon">{ICON[s.state] || s.step}</span>
          <div className="step-body">
            <div className="step-title">
              <strong>{s.step}. {s.roleLabel}</strong>
              {s.state === 'approved' && <span className="muted"> approved by {s.by}</span>}
              {s.state === 'rejected' && <span className="red-text"> rejected by {s.by}</span>}
              {s.state === 'waiting' && <span className="accent"> waiting for {duration(s.waitedMs)}</span>}
            </div>
            {(s.state === 'approved' || s.state === 'rejected') && (
              <div className="muted small">{dateTime(s.at)} · took {duration(s.waitedMs)}</div>
            )}
            {s.comment && <div className="comment">“{s.comment}”</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
