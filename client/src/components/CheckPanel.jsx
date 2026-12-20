// What the automated check found on one version: where on the pack, what's wrong, and which rule.
// Also shows what the AI read off the label, so a reviewer can see why a finding was raised.
import { Fragment, useState } from 'react';
import { api, downloadReport } from '../api.js';
import { Pill } from './Layout.jsx';

/** "MRP_TEXT_TOO_SMALL" -> "MRP text too small" */
export function humanType(t) {
  const s = t.replace(/_/g, ' ').toLowerCase().replace(/\bmrp\b/g, 'MRP');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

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
    <section className="sheet">
      <div className="sheet-head">
        <h2>Check results</h2>
        {c.status === 'done' && (errors.length ? <Pill tone="red">{errors.length} to fix</Pill> : <Pill tone="green">No issues</Pill>)}
      </div>

      {c.status === 'pending' && <div className="checking"><span className="spinner" aria-hidden="true" />Reading the label and checking it against the rule sheet. This takes a few seconds.</div>}

      {c.status === 'failed' && (
        <div className="alert amber">
          <p>The check didn't run: {c.error}</p>
          <button className="btn small" onClick={recheck} disabled={busy}>{busy ? 'Running…' : 'Run the check again'}</button>
        </div>
      )}

      {c.status === 'done' && (
        <>
          {errors.length === 0 && <p className="muted">Everything on the rule sheet is present and matches the product master. Reviewers still make the decision.</p>}
          {(errors.length > 0 || warnings.length > 0) && (
            <ol className="marks">
              {[...errors, ...warnings].map((f, i) => (
                <li key={i} className={`mark ${f.severity}`}>
                  <div className="mark-where">{f.location ?? 'On the pack'}</div>
                  <div className="mark-what">{humanType(f.errorType)}{f.severity === 'warning' && <span className="advisory">Advisory</span>}</div>
                  <p className="mark-detail">{f.detail}</p>
                  <div className="mark-rule">Rule {f.ruleId}: {f.ruleTitle}</div>
                </li>
              ))}
            </ol>
          )}
          <div className="row gap">
            <button className="btn quiet small" onClick={download}>Download report (CSV)</button>
            <button className="btn quiet small" onClick={recheck} disabled={busy}>{busy ? 'Checking again…' : 'Check again'}</button>
          </div>
          {c.extraction && (
            <details className="readout">
              <summary>What the AI read off the label</summary>
              <Extraction x={c.extraction} />
              <p className="muted small">Read by {c.model}. The rules above are applied by our own code, not by the AI.</p>
            </details>
          )}
        </>
      )}
      {error && <div className="alert red">{error}</div>}
    </section>
  );
}

function Extraction({ x }) {
  const rows = [
    ['Product name', x.productName],
    ['Net quantity', x.netQuantityMentions?.map((m) => `${m.text} (${m.panel})`).join(', ') || 'Not printed'],
    ['MRP', x.mrp?.present ? x.mrp.text : 'Not printed'],
    ['Inclusive of taxes', x.taxInclusive?.present ? 'Yes' : 'No'],
    ['Batch No.', x.batch?.present ? x.batch.value : 'Not printed'],
    ['Mfg. date', x.mfgDate?.present ? x.mfgDate.text : 'Not printed'],
    ['Expiry', x.expiry?.present ? `${x.expiry.label ?? ''} ${x.expiry.text ?? ''}` : 'Not printed'],
    ['Manufacturer', x.manufacturer?.present ? x.manufacturer.text : 'Not printed'],
    ['Licence no.', x.licenceNumber?.present ? x.licenceNumber.value : 'Not printed'],
    ['Customer care', [x.customerCare?.email, x.customerCare?.phone].filter(Boolean).join(', ') || 'Not printed'],
    ['Ingredients', x.ingredients?.join(', ')],
    ['Claims', x.claims?.join('; ')],
    ['Headings', x.sectionHeadings?.join(', ')],
  ];
  return <dl className="meta compact">{rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v || '–'}</dd></Fragment>)}</dl>;
}
