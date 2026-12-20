// The sign-off docket: the five approvals as a row of sign-off boxes, like the job ticket that travels
// with a print proof. Each box shows who signed, when, how long the step took, and their note.
import { duration, dateTime } from '../format.js';

const STATE_LABEL = { approved: 'Approved', rejected: 'Rejected', waiting: 'Waiting', not_reached: 'Not reached' };

export default function Docket({ version }) {
  return (
    <ol className="docket" aria-label="Sign-off route">
      {version.timeline.map((s) => (
        <li key={s.step} className={`slot ${s.state}`}>
          <div className="slot-head">
            <span className="slot-step">{s.step}</span>
            <span className="slot-role">{s.roleLabel}</span>
          </div>
          <div className="slot-body">
            {s.state === 'approved' || s.state === 'rejected' ? (
              <>
                <span className="stamp">{STATE_LABEL[s.state]}</span>
                <span className="slot-name">{s.by}</span>
                <span className="slot-meta">{dateTime(s.at)}</span>
                <span className="slot-meta">Took {duration(s.waitedMs)}</span>
              </>
            ) : s.state === 'waiting' ? (
              <>
                <span className="stamp">Waiting</span>
                <span className="slot-meta">for {duration(s.waitedMs)}</span>
              </>
            ) : (
              <span className="slot-meta">Not reached</span>
            )}
          </div>
          {s.comment && <p className="slot-note">{s.comment}</p>}
        </li>
      ))}
    </ol>
  );
}
