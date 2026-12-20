// Rules 3.1 (only approved claims), 3.2 (no medical words), 3.3 (no absolute words).
//
// 3.2 and 3.3 are fixed word lists: deterministic, instant, explainable. No AI needed.
// 3.1 needs judgement ("Non-sticky, lightweight" means the same as "Lightweight, non-sticky"),
// so claims that aren't an exact or near-exact match go to an AI "claim judge".
// The judge is passed in (dependency injection), so tests can use a fake one with no API call.
import { finding } from '../catalog.js';
import { normalize, similarity } from '../../../lib/text.js';

export const MEDICAL_TERMS = ['cure', 'cures', 'cured', 'curing', 'treat', 'treats', 'treatment', 'treating', 'heal', 'heals', 'healing', 'prevent', 'prevents', 'prevention', 'disease', 'diseases', 'medicine', 'medicinal', 'clinically proven'];
export const ABSOLUTE_TERMS = ['100%', 'guaranteed', 'guarantee', 'permanent', 'permanently', 'instant results', 'miracle'];

function termRegex(term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  // Word boundaries, except "100%" which ends in a symbol.
  const start = /^\w/.test(term) ? '\\b' : '(?<![\\w])';
  const end = /\w$/.test(term) ? '\\b' : '';
  return new RegExp(`${start}${escaped}${end}`, 'i');
}

export function findTerms(text, terms, allowed = []) {
  const allowedNorm = allowed.map(normalize);
  return terms.filter((t) => termRegex(t).test(text) && !allowedNorm.some((a) => termRegex(t).test(a)));
}

/** Exact or near-exact match to an approved claim (wording/punctuation differences only). */
export function matchesApproved(claim, approved) {
  const c = normalize(claim).replace(/[^\w%+ ]/g, '');
  return approved.some((a) => {
    const n = normalize(a).replace(/[^\w%+ ]/g, '');
    return n === c || similarity(n, c) >= 0.9;
  });
}

export async function checkClaims({ x, product, judgeClaims }) {
  const out = [];
  const approved = product?.approvedClaims ?? [];
  // Text a shopper reads as marketing: claims, the variant line and any other badges or taglines.
  const marketing = [...x.claims, ...(x.variant ? [x.variant] : []), ...x.otherText];
  const flagged = new Set();

  for (const text of marketing) {
    const medical = findTerms(text, MEDICAL_TERMS, approved);
    if (medical.length) {
      out.push(finding('3.2', 'MEDICAL_CLAIM', `"${text}" uses a medical/therapeutic word (${medical.join(', ')}), which is never allowed.`, { evidence: text }));
      flagged.add(text);
    }
    const absolute = findTerms(text, ABSOLUTE_TERMS, approved);
    if (absolute.length) {
      out.push(finding('3.3', 'ABSOLUTE_CLAIM', `"${text}" uses an absolute/guarantee word (${absolute.join(', ')}), which is never allowed.`, { evidence: text }));
      flagged.add(text);
    }
  }

  if (!product) return out;

  // 3.1: claims that weren't already flagged and don't match an approved claim.
  const candidates = x.claims.filter((c) => !flagged.has(c) && !matchesApproved(c, approved));
  if (candidates.length === 0) return out;

  let verdicts = null;
  if (judgeClaims) {
    try {
      verdicts = await judgeClaims(candidates, approved);
    } catch (err) {
      console.warn('[claims] claim judge failed:', err.message);
    }
  }

  for (const claim of candidates) {
    const v = verdicts?.find((r) => normalize(r.claim) === normalize(claim));
    if (!v) {
      out.push(
        finding('3.1', 'UNVERIFIED_CLAIM', `"${claim}" is not an approved claim and couldn't be checked automatically. A reviewer must confirm it.`, {
          severity: 'warning', evidence: claim,
        }),
      );
    } else if (!v.sameMeaning) {
      out.push(
        finding('3.1', 'UNAPPROVED_CLAIM', `"${claim}" is not in the approved claims list${v.reason ? ` (${v.reason})` : ''}.`, { evidence: claim }),
      );
    }
  }
  return out;
}
