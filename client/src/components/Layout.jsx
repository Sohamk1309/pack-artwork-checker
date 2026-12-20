import { NavLink, Link } from 'react-router-dom';
import { useAuth, canUpload } from '../auth.jsx';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">✓</span> Pack Artwork Checker
        </Link>
        <nav className="nav">
          <NavLink to="/" end>Artworks</NavLink>
          {canUpload(user) && <NavLink to="/upload">Upload</NavLink>}
          <NavLink to="/audit">Audit trail</NavLink>
        </nav>
        <div className="me">
          <div className="me-text">
            <strong>{user.name}</strong>
            <span>{user.roleLabel}</span>
          </div>
          <button className="btn ghost small" onClick={logout} title="Sign out to switch to another role">Switch user</button>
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
  if (check.status === 'pending') return <Pill tone="blue">Checking…</Pill>;
  if (check.status === 'failed') return <Pill tone="grey">Check failed</Pill>;
  if (check.result === 'PASS') return <Pill tone="green">No issues</Pill>;
  return <Pill tone="red">{check.errors} issue{check.errors === 1 ? '' : 's'}</Pill>;
}
