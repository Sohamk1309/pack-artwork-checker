// Upload a revised version. Highlighted when the current version was rejected.
import { useState } from 'react';
import { api } from '../api.js';
import FileDrop from './FileDrop.jsx';

export default function NewVersionForm({ artwork, current, onUploaded }) {
  const rejected = current.workflow.status === 'rejected';
  const [open, setOpen] = useState(rejected);
  const [file, setFile] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!file) return setError('Choose the revised artwork first.');
    setBusy(true);
    setError('');
    const form = new FormData();
    form.append('file', file);
    if (note.trim()) form.append('note', note.trim());
    try {
      await api.addVersion(artwork.id, form);
      setFile(null);
      setNote('');
      setOpen(false);
      await onUploaded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return <button className="btn ghost" onClick={() => setOpen(true)}>Upload a new version (v{current.number + 1})</button>;
  }

  return (
    <form className={`card stack ${rejected ? 'highlight' : ''}`} onSubmit={submit}>
      <h2>Upload v{current.number + 1}</h2>
      {rejected && <p className="small">v{current.number} was rejected. Fix the comments above and upload the revised file; approvals restart at step 1.</p>}
      {!rejected && current.workflow.status === 'in_review' && <p className="small muted">This replaces v{current.number} in review. Approvals restart at step 1.</p>}
      <FileDrop file={file} onFile={setFile} />
      <label>What changed<textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. MRP corrected to Rs 449" /></label>
      {error && <div className="alert red">{error}</div>}
      <div className="row gap">
        <button className="btn primary" disabled={busy}>{busy ? 'Uploading…' : `Upload v${current.number + 1}`}</button>
        {!rejected && <button type="button" className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>}
      </div>
    </form>
  );
}
