import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth, canUpload } from '../auth.jsx';
import FileDrop from '../components/FileDrop.jsx';

export default function Upload() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [file, setFile] = useState(null);
  const [productCode, setProductCode] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { api.products().then((r) => setProducts(r.products)).catch(() => {}); }, []);

  if (!canUpload(user)) return <div className="alert amber">Only designers and design leads upload artwork. Reviewers sign it off from the artwork page.</div>;

  async function submit(e) {
    e.preventDefault();
    if (!file) return setError('Choose an artwork image first.');
    setBusy(true);
    setError('');
    const form = new FormData();
    form.append('file', file);
    if (productCode) form.append('productCode', productCode);
    if (title.trim()) form.append('title', title.trim());
    if (note.trim()) form.append('note', note.trim());
    try {
      const r = await api.createArtwork(form);
      navigate(`/artworks/${r.artworkId}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head"><div><h1>Upload artwork</h1><p className="lede">The check runs as soon as the file arrives and takes a few seconds. The artwork then goes to the design lead for sign-off.</p></div></div>
      <form className="sheet stack narrow" onSubmit={submit}>
        <FileDrop file={file} onFile={setFile} />
        <label>
          Product
          <select value={productCode} onChange={(e) => setProductCode(e.target.value)}>
            <option value="">Detect from the artwork</option>
            {products.map((p) => <option key={p.code} value={p.code}>{p.name}, {p.netQuantity}, Rs {p.mrp}</option>)}
          </select>
          <span className="hint">Choosing the product is the safest option. Detection matches the product name printed on the pack.</span>
        </label>
        <label>Title <span className="muted">(optional)</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Rosemary Hair Growth Oil – 200 ml label" /></label>
        <label>Note for reviewers <span className="muted">(optional)</span><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What is this artwork?" /></label>
        {error && <div className="alert red">{error}</div>}
        <div><button className="btn primary" disabled={busy}>{busy ? 'Uploading…' : 'Upload and check'}</button></div>
      </form>
    </>
  );
}
