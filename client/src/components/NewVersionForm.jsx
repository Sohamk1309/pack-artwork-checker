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
    return <button className="btn quiet" onClick={() => setOpen(true)}>Upload v{current.number + 1}</button>;
  }

  return (
    <form className={`sheet stack ${rejected ? 'needs-you' : ''}`} onSubmit={submit}>
      <h2>Upload v{current.number + 1}</h2>
      {rejected && <p>v{current.number} was sent back. Address the notes in the sign-off above, then upload the revised file. Sign-off restarts at step 1.</p>}
      {!rejected && current.workflow.status === 'in_review' && <p className="muted">This replaces v{current.number} in review, and sign-off restarts at step 1.</p>}
      <FileDrop file={file} onFile={setFile} />
      <label>What changed<textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. MRP corrected to Rs 449" /></label>
      {error && <div className="alert red">{error}</div>}
      <div className="row gap">
        <button className="btn primary" disabled={busy}>{busy ? 'Uploading…' : `Upload v${current.number + 1}`}</button>
        {!rejected && <button type="button" className="btn quiet" onClick={() => setOpen(false)}>Cancel</button>}
      </div>
    </form>
  );
}
