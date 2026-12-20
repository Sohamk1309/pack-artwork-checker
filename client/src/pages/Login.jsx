import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { RegMark } from '../components/Layout.jsx';

// Demo team (created by `npm run seed`). Emails only: the password is shared through the challenge portal.
const DEMO = [
  ['Designer', 'designer@packcheck.test', 'Uploads artwork'],
  ['Design lead', 'designlead@packcheck.test', 'Signs off step 1'],
  ['Second design lead', 'designlead2@packcheck.test', 'Signs off step 1 when the first lead uploaded'],
  ['Brand manager', 'brand@packcheck.test', 'Signs off step 2'],
  ['Regulatory', 'regulatory@packcheck.test', 'Signs off step 3'],
  ['Quality', 'quality@packcheck.test', 'Signs off step 4'],
  ['Print vendor', 'vendor@packcheck.test', 'Signs off step 5'],
];

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div className="login-sheet">
        <div className="brand large"><RegMark size={28} /> Pack Artwork Checker</div>
        <p className="lede">Every pack label is checked against the rule sheet, then signed off by design, brand, regulatory, quality and the print vendor before it goes to print.</p>

        <form onSubmit={submit} className="stack">
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
          {error && <div className="alert red">{error}</div>}
          <button className="btn primary wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>

      <aside className="login-team">
        <h2>Demo team</h2>
        <p className="muted">Choose a person to fill in their email. Everyone uses the password from the reviewer notes.</p>
        <ul>
          {DEMO.map(([role, mail, what]) => (
            <li key={mail}>
              <button type="button" className={email === mail ? 'on' : ''} onClick={() => setEmail(mail)}>
                <span className="team-role">{role}</span>
                <span className="team-what">{what}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
