// The automated check for one version: errors first, then warnings, each with its rule number.
// Also shows what the AI read off the label, so a reviewer can see WHY a finding was raised.
import { Fragment, useState } from 'react';
import { api, downloadReport } from '../api.js';
import { Pill } from './Layout.jsx';

export default function CheckPanel({ artwork, version, onRechecked }) {
  const c = version.check;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const errors = c.findings?.filter((f) => f.severity === 'error') ?? [];
  const warnings = c.findings?.filter((f) => f.severity === 'warning') ?? [];

  async function recheck() {
    setBusy(true);
    setError('');
    try { await api.recheck(version.id); await onRechecked(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function download() {
    try { await downloadReport(artwork.id, version.number, `${artwork.code}-v${version.number}-check.csv`); } catch (e) { setError(e.message); }
  }

  return (
    <div className="card">
      <div className="section-head">
        <h2>Automated check</h2>
        {c.status === 'done' && (c.result === 'PASS' ? <Pill tone="green">No issues found</Pill> : <Pill tone="red">{errors.length} issue{errors.length === 1 ? '' : 's'}</Pill>)}
      </div>

      {c.status === 'pending' && <div className="checking"><span className="spinner" /> Reading the artwork and checking it against the rules…</div>}

      {c.status === 'failed' && (
        <div className="alert amber">
          The check couldn't run: {c.error}
          <div><button className="btn small" onClick={recheck} disabled={busy}>{busy ? 'Running…' : 'Re-run check'}</button></div>
        </div>
      )}

      {c.status === 'done' && (
        <>
          {errors.length === 0 && <p className="muted">Every rule in the rule sheet passed against the product master. Reviewers still decide.</p>}
          <ul className="findings">
            {errors.map((f, i) => <Finding key={`e${i}`} f={f} />)}
            {warnings.map((f, i) => <Finding key={`w${i}`} f={f} />)}
          </ul>
          <div className="row gap">
            <button className="btn ghost small" onClick={download}>Download report (CSV)</button>
            <button className="btn ghost small" onClick={recheck} disabled={busy}>{busy ? 'Re-checking…' : 'Re-run check'}</button>
          </div>
          {c.extraction && (
            <details className="extraction">
              <summary>What the AI read off the label ({c.model})</summary>
              <Extraction x={c.extraction} />
            </details>
          )}
        </>
      )}
      {error && <div className="alert red">{error}</div>}
    </div>
  );
}

/** "MRP_TEXT_TOO_SMALL" -> "MRP text too small" */
function humanType(t) {
  const s = t.replace(/_/g, ' ').toLowerCase().replace(/\bmrp\b/g, 'MRP');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Finding({ f }) {
  return (
    <li className={`finding ${f.severity}`}>
      <span className="rule" title={f.ruleTitle}>Rule {f.ruleId}</span>
      <div>
        <div className="finding-type">{humanType(f.errorType)}{f.severity === 'warning' && <span className="muted"> · for review</span>}</div>
        <div>{f.detail}</div>
        <div className="muted small">{f.ruleTitle}</div>
      </div>
    </li>
  );
}

function Extraction({ x }) {
  const rows = [
    ['Product name', x.productName],
    ['Net quantity', x.netQuantityMentions?.map((m) => `${m.text} (${m.panel})`).join(', ') || 'not printed'],
    ['MRP', x.mrp?.present ? x.mrp.text : 'not printed'],
    ['Inclusive of taxes', x.taxInclusive?.present ? 'yes' : 'no'],
    ['Batch No.', x.batch?.present ? x.batch.value : 'not printed'],
    ['Mfg. date', x.mfgDate?.present ? x.mfgDate.text : 'not printed'],
    ['Expiry', x.expiry?.present ? `${x.expiry.label ?? ''} ${x.expiry.text ?? ''}` : 'not printed'],
    ['Manufacturer', x.manufacturer?.present ? x.manufacturer.text : 'not printed'],
    ['Licence no.', x.licenceNumber?.present ? x.licenceNumber.value : 'not printed'],
    ['Customer care', [x.customerCare?.email, x.customerCare?.phone].filter(Boolean).join(' · ') || 'not printed'],
    ['Ingredients', x.ingredients?.join(', ')],
    ['Claims', x.claims?.join(' · ')],
    ['Headings', x.sectionHeadings?.join(', ')],
  ];
  return <dl className="meta compact">{rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v || '–'}</dd></Fragment>)}</dl>;
}
