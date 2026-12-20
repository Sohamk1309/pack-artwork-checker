// Small text helpers used by the rule engine.
// Kept separate and pure (no I/O) so they're easy to unit test.

/** Lower-case, unify quotes/dashes, collapse spaces, drop trailing punctuation. */
export function normalize(str) {
  return String(str ?? '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:]+$/g, '')
    .trim();
}

/**
 * Levenshtein edit distance: the number of single-character insertions,
 * deletions or substitutions needed to turn `a` into `b`.
 * "Niacinamde" -> "Niacinamide" = 1 (one missing "i").
 */
export function editDistance(a, b) {
  a = String(a);
  b = String(b);
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

/** 0..1, where 1 means identical (after normalising). */
export function similarity(a, b) {
  const x = normalize(a);
  const y = normalize(b);
  const longest = Math.max(x.length, y.length);
  if (longest === 0) return 1;
  return 1 - editDistance(x, y) / longest;
}

/**
 * "Looks like a typo of": close but not identical.
 * A typo is a small number of edits relative to the word length.
 */
export function isLikelyTypo(printed, correct) {
  const x = normalize(printed);
  const y = normalize(correct);
  if (x === y) return false;
  const d = editDistance(x, y);
  return d <= 3 && d / Math.max(y.length, 1) <= 0.25;
}

/**
 * Find the words that differ between a printed phrase and the correct one,
 * e.g. "10% Niacinamde Face Serum" vs "10% Niacinamide Face Serum" -> [{printed:"Niacinamde", correct:"Niacinamide"}].
 * Used to make findings say exactly what is wrong.
 */
export function wordDiffs(printed, correct) {
  const p = String(printed).split(/\s+/).filter(Boolean);
  const c = String(correct).split(/\s+/).filter(Boolean);
  if (p.length !== c.length) return [];
  const out = [];
  for (let i = 0; i < p.length; i++) {
    if (normalize(p[i]) !== normalize(c[i])) out.push({ printed: p[i], correct: c[i] });
  }
  return out;
}

/** Escape a value for a CSV cell. */
export function csvCell(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
