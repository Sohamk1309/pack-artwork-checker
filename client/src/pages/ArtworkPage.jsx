// One artwork: its versions, the automated check, the five-step approval timeline,
// the approve/reject box for whoever's turn it is, and the full history.
import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth, canUpload } from '../auth.jsx';
import { Pill } from '../components/Layout.jsx';
import CheckPanel from '../components/CheckPanel.jsx';
import Timeline from '../components/Timeline.jsx';
import DecisionBox from '../components/DecisionBox.jsx';
import NewVersionForm from '../components/NewVersionForm.jsx';
import History from '../components/History.jsx';
import { STATUS, VERSION_STATUS, dateTime } from '../format.js';

export default function ArtworkPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [artwork, setArtwork] = useState(null);
  const [selected, setSelected] = useState(null); // version number being viewed
  const [error, setError] = useState('');
  const [historyKey, setHistoryKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const a = await api.artwork(id);
      setArtwork(a);
      setHistoryKey((k) => k + 1);
      return a;
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => { setSelected(null); load(); }, [load]);

  // While any check is still running, refresh every 3 seconds.
  const pending = artwork?.versions.some((v) => v.check.status === 'pending');
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [pending, load]);

  if (error && !artwork) return <div className="alert red">{error} <Link to="/">Back to artworks</Link></div>;
  if (!artwork) return <div className="card muted">Loading…</div>;

  const current = artwork.versions.find((v) => v.id === artwork.currentVersionId);
  const version = artwork.versions.find((v) => v.number === selected) ?? current;
  const isCurrent = version.id === artwork.currentVersionId;
  const vs = VERSION_STATUS[version.workflow.status];

  return (
    <>
      <div className="crumbs"><Link to="/">Artworks</Link> / {artwork.code}</div>
      <div className="page-head">
        <div>
          <h1>{artwork.title}</h1>
          <p className="muted">
            {artwork.product ? `${artwork.product.name} · ${artwork.product.netQuantity} · MRP Rs ${artwork.product.mrp}` : 'Product not identified yet'} · created by {artwork.createdBy?.name}
          </p>
        </div>
        <Pill tone={STATUS[artwork.status].tone}>{STATUS[artwork.status].label}</Pill>
      </div>

      {artwork.readyVersionId && artwork.readyVersionId !== artwork.currentVersionId && (
        <div className="alert green">
          v{artwork.versions.find((v) => v.id === artwork.readyVersionId)?.number} is the approved print version. v{current.number} is in review and will replace it only once fully approved.
        </div>
      )}

      <div className="version-tabs">
        {artwork.versions.map((v) => (
          <button key={v.id} className={v.id === version.id ? 'active' : ''} onClick={() => setSelected(v.number)}>
            v{v.number}
            <span className={`dot ${VERSION_STATUS[v.workflow.status].tone}`} title={VERSION_STATUS[v.workflow.status].label} />
            {v.id === artwork.readyVersionId && <span className="tag">print</span>}
          </button>
        ))}
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="section-head">
            <h2>Version {version.number} <Pill tone={vs.tone}>{vs.label}</Pill></h2>
            <a className="btn ghost small" href={version.file.url} target="_blank" rel="noreferrer">Open full size</a>
          </div>
          <a href={version.file.url} target="_blank" rel="noreferrer" className="artwork-img">
            <img src={version.file.url} alt={`${artwork.title} version ${version.number}`} />
          </a>
          <dl className="meta">
            <dt>Uploaded</dt><dd>{dateTime(version.uploadedAt)} by {version.uploadedBy?.name} ({version.uploadedBy?.roleLabel})</dd>
            <dt>File</dt><dd>{version.file.originalName} <span className="muted mono" title={version.file.sha256}>· sha256 {version.file.sha256?.slice(0, 10)}…</span></dd>
            {version.note && (<><dt>Note</dt><dd>{version.note}</dd></>)}
          </dl>
        </section>

        <section className="stack">
          <CheckPanel artwork={artwork} version={version} onRechecked={load} />
          <div className="card">
            <h2>Approvals</h2>
            <Timeline version={version} />
            {isCurrent && <DecisionBox artwork={artwork} version={version} user={user} onDone={load} />}
            {!isCurrent && <p className="muted small">This is an older version. Actions happen on v{current.number}.</p>}
          </div>
          {canUpload(user) && <NewVersionForm artwork={artwork} current={current} onUploaded={async () => { setSelected(null); await load(); }} />}
        </section>
      </div>

      <History artworkId={artwork.id} refreshKey={historyKey} />
    </>
  );
}
