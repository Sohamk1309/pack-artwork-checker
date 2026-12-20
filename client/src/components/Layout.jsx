import { NavLink, Link } from 'react-router-dom';
import { useAuth, canUpload } from '../auth.jsx';

/** A printer's registration mark: the target printed on every proof sheet to line up the inks. */
export function RegMark({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="8" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M16 2v28M2 16h28" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand"><RegMark /> Pack Artwork Checker</Link>
        <nav className="nav">
          <NavLink to="/" end>Artworks</NavLink>
          {canUpload(user) && <NavLink to="/upload">Upload</NavLink>}
          <NavLink to="/audit">Audit trail</NavLink>
        </nav>
        <div className="me">
          <div className="me-text">
            <span className="me-name">{user.name}</span>
            <span className="me-role">{user.roleLabel}</span>
          </div>
          <button className="btn quiet small" onClick={logout} title="Sign out to switch to another role">Switch user</button>
        </div>
      </header>
      <main className="page">{children}</main>
    </div>
  );
}

export function Pill({ tone = 'grey', children }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

export function CheckBadge({ check }) {
  if (!check) return null;
  if (check.status === 'pending') return <Pill tone="blue">Checking</Pill>;
  if (check.status === 'failed') return <Pill tone="grey">Check didn't run</Pill>;
  if (check.result === 'PASS') return <Pill tone="green">No issues</Pill>;
  return <Pill tone="red">{check.errors} issue{check.errors === 1 ? '' : 's'}</Pill>;
}

/** Five small segments: how far a version has got through the sign-off route. */
export function RouteBar({ step, status }) {
  return (
    <span className="routebar" aria-label={status === 'ready_to_print' ? 'All five approvals' : `At step ${step} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        let cls = '';
        if (status === 'ready_to_print' || n < step) cls = 'done';
        else if (n === step) cls = status === 'changes_requested' ? 'rejected' : 'current';
        return <i key={n} className={cls} />;
      })}
    </span>
  );
}
