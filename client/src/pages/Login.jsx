import { useState } from 'react';
import { useAuth } from '../auth.jsx';

// Demo team (created by `npm run seed`). Emails only: the password is shared through the challenge portal.
const DEMO = [
  ['Designer', 'designer@packcheck.test', 'uploads artwork'],
  ['Design lead', 'designlead@packcheck.test', 'step 1'],
  ['Design lead 2', 'designlead2@packcheck.test', 'step 1 (approves a lead’s own upload)'],
  ['Brand manager', 'brand@packcheck.test', 'step 2'],
  ['Regulatory', 'regulatory@packcheck.test', 'step 3'],
  ['Quality', 'quality@packcheck.test', 'step 4'],
  ['Print vendor', 'vendor@packcheck.test', 'step 5'],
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
    <div className="login-wrap">
      <div className="login-card">
        <div className="brand big"><span className="brand-mark">✓</span> Pack Artwork Checker</div>
        <p className="muted">Check pack artwork against labelling rules, then take it through five approvals before print.</p>

        <form onSubmit={submit} className="stack">
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
          {error && <div className="alert red">{error}</div>}
          <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>

        <div className="demo">
          <div className="demo-title">Demo team: pick a role to fill in the email</div>
          {DEMO.map(([role, mail, what]) => (
            <button key={mail} type="button" className={`demo-row ${email === mail ? 'active' : ''}`} onClick={() => setEmail(mail)}>
              <strong>{role}</strong><span>{what}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
