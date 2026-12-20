// One artwork. Read top to bottom the way a reviewer works:
//   where it stands (sign-off docket) -> your decision -> the proof and what the check found -> history.
import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth, canUpload } from '../auth.jsx';
import { Pill } from '../components/Layout.jsx';
import CheckPanel from '../components/CheckPanel.jsx';
import Docket from '../components/Docket.jsx';
import DecisionBox from '../components/DecisionBox.jsx';
import NewVersionForm from '../components/NewVersionForm.jsx';
import History from '../components/History.jsx';
import { STATUS, VERSION_STATUS, dateTime } from '../format.js';

export default function ArtworkPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [artwork, setArtwork] = useState(null);
  const [selected, setSelected] = useState(null); // version number being viewed; null = current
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

  // While a check is running, refresh every 3 seconds.
  const pending = artwork?.versions.some((v) => v.check.status === 'pending');
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [pending, load]);

  if (error && !artwork) return <div className="alert red">{error} <Link to="/">Back to artworks</Link></div>;
  if (!artwork) return <div className="sheet pad muted">Loading…</div>;

  const current = artwork.versions.find((v) => v.id === artwork.currentVersionId);
  const version = artwork.versions.find((v) => v.number === selected) ?? current;
  const isCurrent = version.id === artwork.currentVersionId;
  const ready = artwork.versions.find((v) => v.id === artwork.readyVersionId);
  const vs = VERSION_STATUS[version.workflow.status];

  return (
    <>
      <div className="crumbs"><Link to="/">Artworks</Link><span aria-hidden="true">/</span>{artwork.code}</div>

      <header className="art-head">
        <div>
          <h1>{artwork.title}</h1>
          <dl className="facts">
            <div><dt>Product</dt><dd>{artwork.product?.name ?? 'Not identified yet'}</dd></div>
            {artwork.product && <div><dt>Net quantity</dt><dd>{artwork.product.netQuantity}</dd></div>}
            {artwork.product && <div><dt>MRP</dt><dd>Rs {artwork.product.mrp}</dd></div>}
            <div><dt>Created by</dt><dd>{artwork.createdBy?.name}</dd></div>
            <div><dt>Print version</dt><dd>{ready ? `v${ready.number}` : 'None approved yet'}</dd></div>
          </dl>
        </div>
        <Pill tone={STATUS[artwork.status].tone}>{STATUS[artwork.status].label}</Pill>
      </header>

      {ready && ready.id !== current.id && (
        <div className="alert green">v{ready.number} stays the approved print version until v{current.number} completes all five sign-offs.</div>
      )}

      <nav className="versions" aria-label="Versions">
        {artwork.versions.map((v) => (
          <button key={v.id} className={v.id === version.id ? 'on' : ''} onClick={() => setSelected(v.number)}>
            <span className="v-num">v{v.number}</span>
            <span className={`v-state ${VERSION_STATUS[v.workflow.status].tone}`}>{VERSION_STATUS[v.workflow.status].label}</span>
          </button>
        ))}
      </nav>

      <section className="sheet">
        <div className="sheet-head">
          <h2>Sign-off for v{version.number}</h2>
          {!isCurrent && <span className="muted small">Older version, shown for reference</span>}
        </div>
        <Docket version={version} />
        {isCurrent && <DecisionBox artwork={artwork} version={version} user={user} onDone={load} />}
      </section>

      <div className="proof-grid">
        <section className="sheet">
          <div className="sheet-head">
            <h2>Proof, v{version.number} <Pill tone={vs.tone}>{vs.label}</Pill></h2>
            <a className="btn quiet small" href={version.file.url} target="_blank" rel="noreferrer">Open full size</a>
          </div>
          <a href={version.file.url} target="_blank" rel="noreferrer" className="lighttable">
            <img src={version.file.url} alt={`${artwork.title}, version ${version.number}`} />
          </a>
          <dl className="meta">
            <dt>Uploaded</dt><dd>{dateTime(version.uploadedAt)} by {version.uploadedBy?.name}, {version.uploadedBy?.roleLabel.toLowerCase()}</dd>
            <dt>File</dt><dd>{version.file.originalName}</dd>
            <dt>Fingerprint</dt><dd className="code" title={`SHA-256 ${version.file.sha256}`}>{version.file.sha256?.slice(0, 16)}</dd>
            {version.note && (<><dt>Designer's note</dt><dd>{version.note}</dd></>)}
          </dl>
        </section>

        <div className="stack">
          <CheckPanel artwork={artwork} version={version} onRechecked={load} />
          {canUpload(user) && <NewVersionForm artwork={artwork} current={current} onUploaded={async () => { setSelected(null); await load(); }} />}
        </div>
      </div>

      <History artworkId={artwork.id} refreshKey={historyKey} />
    </>
  );
}
