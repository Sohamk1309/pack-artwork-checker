import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth, canUpload, STEPS } from '../auth.jsx';
import { Pill, CheckBadge } from '../components/Layout.jsx';
import { STATUS, since } from '../format.js';

const TABS = [
  ['mine', 'Waiting on me'],
  ['all', 'All'],
  ['in_review', 'In review'],
  ['changes_requested', 'Changes requested'],
  ['ready_to_print', 'Ready to print'],
];

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isReviewer = STEPS.includes(user.role);
  const [tab, setTab] = useState(isReviewer ? 'mine' : 'all');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const params = tab === 'mine' ? { mine: '1' } : tab === 'all' ? {} : { status: tab };
    const load = () => api.artworks(params).then((d) => alive && setData(d)).catch((e) => alive && setError(e.message));
    load();
    const t = setInterval(load, 10000); // keep "waiting for" times and check results fresh
    return () => { alive = false; clearInterval(t); };
  }, [tab]);

  const counts = data?.counts ?? {};
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Artworks</h1>
          <p className="muted">
            {isReviewer ? `You review at step ${STEPS.indexOf(user.role) + 1} of 5 (${user.roleLabel}).` : 'Upload artwork and track it through review.'}
          </p>
        </div>
        {canUpload(user) && <Link to="/upload" className="btn primary">Upload artwork</Link>}
      </div>

      <div className="stats">
        {isReviewer && <Stat label="Waiting on me" value={counts.waiting_on_me} tone="blue" onClick={() => setTab('mine')} />}
        <Stat label="In review" value={counts.in_review} tone="amber" onClick={() => setTab('in_review')} />
        <Stat label="Changes requested" value={counts.changes_requested} tone="red" onClick={() => setTab('changes_requested')} />
        <Stat label="Ready to print" value={counts.ready_to_print} tone="green" onClick={() => setTab('ready_to_print')} />
      </div>

      <div className="tabs">
        {TABS.filter(([k]) => k !== 'mine' || isReviewer).map(([k, label]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {error && <div className="alert red">{error}</div>}
      {!data ? (
        <div className="card muted">Loading…</div>
      ) : data.artworks.length === 0 ? (
        <div className="card empty">
          {tab === 'mine' ? 'Nothing is waiting on you right now.' : 'No artworks here yet.'}
          {canUpload(user) && tab !== 'mine' && <> <Link to="/upload">Upload the first one.</Link></>}
        </div>
      ) : (
        <div className="card flush">
          <table className="table clickable">
            <thead>
              <tr><th>Artwork</th><th>Product</th><th>Version</th><th>Automated check</th><th>Status</th><th>Waiting on</th></tr>
            </thead>
            <tbody>
              {data.artworks.map((a) => (
                <tr key={a.id} onClick={() => navigate(`/artworks/${a.id}`)}>
                  <td><div className="strong">{a.title}</div><div className="muted small">{a.code}</div></td>
                  <td>{a.product?.name ?? <span className="muted">Detecting…</span>}</td>
                  <td>
                    v{a.currentVersion?.number}
                    {a.readyVersion && a.readyVersion !== a.currentVersion?.number && <div className="muted small">v{a.readyVersion} is ready to print</div>}
                  </td>
                  <td><CheckBadge check={a.currentVersion?.check} /></td>
                  <td><Pill tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Pill></td>
                  <td>
                    {a.waitingOn ? (
                      <><div className={a.waitingOn.role === user.role ? 'strong accent' : ''}>{a.waitingOn.label}</div><div className="muted small">for {since(a.waitingOn.since)}</div></>
                    ) : a.status === 'changes_requested' ? <span className="muted">Design (new version)</span> : <span className="muted">–</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Stat({ label, value, tone, onClick }) {
  return (
    <button className={`stat ${tone}`} onClick={onClick}>
      <span className="stat-value">{value ?? '–'}</span>
      <span className="stat-label">{label}</span>
    </button>
  );
}
