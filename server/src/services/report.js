// Turns findings into the CSV format the brief requires:
//   artwork,error_type,detail
// One row per problem; an artwork with no problems gets one row with error_type NONE.
// Only "error" findings go in the CSV. Warnings are advice for reviewers, and counting them
// as problems would be false alarms on correct artworks.
import { csvCell } from '../lib/text.js';

export const CSV_HEADER = 'artwork,error_type,detail';

export function toCsvRows(artwork, findings) {
  const errors = findings.filter((f) => f.severity === 'error');
  if (errors.length === 0) return [{ artwork, error_type: 'NONE', detail: 'No problems found against the rule sheet and product master.' }];
  return errors.map((f) => ({ artwork, error_type: f.errorType, detail: `[Rule ${f.ruleId}]${f.location ? ` ${f.location}:` : ''} ${f.detail}` }));
}

export function rowsToCsv(rows) {
  return [CSV_HEADER, ...rows.map((r) => [r.artwork, r.error_type, r.detail].map(csvCell).join(','))].join('\n') + '\n';
}
