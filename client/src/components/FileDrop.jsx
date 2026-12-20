import { useRef, useState } from 'react';

const OK_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX = 10 * 1024 * 1024;

// Drag-and-drop or click to choose. Checks type and size before uploading (the server checks again).
export default function FileDrop({ file, onFile }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');

  function take(f) {
    if (!f) return;
    if (!OK_TYPES.includes(f.type)) return setError('Use a PNG, JPEG or WebP image.');
    if (f.size > MAX) return setError('The file must be 10 MB or smaller.');
    setError('');
    onFile(f);
  }

  return (
    <div
      className={`drop ${over ? 'over' : ''}`}
      onClick={() => input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
    >
      <input ref={input} type="file" accept={OK_TYPES.join(',')} hidden onChange={(e) => take(e.target.files[0])} />
      {file ? (
        <><strong>{file.name}</strong><span className="muted">{(file.size / 1024).toFixed(0)} KB. Click to choose a different file.</span></>
      ) : (
        <><strong>Drop the artwork here, or click to choose a file</strong><span className="muted">PNG, JPEG or WebP, up to 10 MB</span></>
      )}
      {error && <span className="error-text">{error}</span>}
    </div>
  );
}
