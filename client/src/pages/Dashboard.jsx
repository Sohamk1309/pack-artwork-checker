import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth, canUpload, STEPS } from '../auth.jsx';
import { Pill, CheckBadge, RouteBar } from '../components/Layout.jsx';
import { STATUS, since } from '../format.js';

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
    const t = setInterval(load, 10000); // keep waiting times and check results fresh
    return () => { alive = false; clearInterval(t); };
  }, [tab]);

  const c = data?.counts ?? {};
  const tabs = [
    ...(isReviewer ? [['mine', 'Waiting on me', c.waiting_on_me]] : []),
    ['in_review', 'In review', c.in_review],
    ['changes_requested', 'Changes requested', c.changes_requested],
    ['ready_to_print', 'Ready to print', c.ready_to_print],
    ['all', 'All', c.total],
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Artworks</h1>
          <p className="lede">
            {isReviewer
              ? `You sign off at step ${STEPS.indexOf(user.role) + 1} of 5, as ${user.roleLabel.toLowerCase()}.`
              : 'Upload pack artwork, see what the check finds, and follow it through sign-off.'}
          </p>
        </div>
        {canUpload(user) && <Link to="/upload" className="btn primary">Upload artwork</Link>}
      </div>

      <div className="filters" role="tablist">
        {tabs.map(([k, label, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`filter ${tab === k ? 'on' : ''} ${k === 'mine' && n ? 'attention' : ''}`} onClick={() => setTab(k)}>
            {label}<span className="count">{n ?? '–'}</span>
          </button>
        ))}
      </div>

      {error && <div className="alert red">{error}</div>}
      {!data ? (
        <div className="sheet pad muted">Loading…</div>
      ) : data.artworks.length === 0 ? (
        <div className="sheet empty">
          {tab === 'mine' ? <p>Nothing is waiting on you.</p> : <p>No artworks here yet.</p>}
          {canUpload(user) && tab !== 'mine' && <Link to="/upload" className="btn primary">Upload artwork</Link>}
        </div>
      ) : (
        <div className="sheet flush">
          <table className="table rows-link">
            <thead>
              <tr><th>Artwork</th><th>Version</th><th>Check</th><th>Sign-off</th><th>Waiting on</th></tr>
            </thead>
            <tbody>
              {data.artworks.map((a) => {
                const mine = a.waitingOn?.role === user.role;
                return (
                  <tr key={a.id} onClick={() => navigate(`/artworks/${a.id}`)} className={mine ? 'mine' : ''}>
                    <td>
                      <Link to={`/artworks/${a.id}`} className="row-title" onClick={(e) => e.stopPropagation()}>{a.title}</Link>
                      <div className="sub">{a.code}, {a.product?.name ?? 'product being detected'}</div>
                    </td>
                    <td className="nowrap">
                      v{a.currentVersion?.number}
                      {a.readyVersion && a.readyVersion !== a.currentVersion?.number && <div className="sub">v{a.readyVersion} approved for print</div>}
                    </td>
                    <td><CheckBadge check={a.currentVersion?.check} /></td>
                    <td className="nowrap">
                      <RouteBar step={a.currentVersion?.step} status={a.status} />
                      <div className="sub"><Pill tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Pill></div>
                    </td>
                    <td>
                      {a.waitingOn ? (
                        <><div className={mine ? 'you' : ''}>{mine ? 'You' : a.waitingOn.label}</div><div className="sub">for {since(a.waitingOn.since)}</div></>
                      ) : a.status === 'changes_requested' ? <span className="sub">Design, for a new version</span> : <span className="sub">Nobody</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
