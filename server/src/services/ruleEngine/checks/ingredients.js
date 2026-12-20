// Rule 1.11 (full list, same order) and rule 2.2 (spelling) for ingredients and section headings.
//
// How the ingredient comparison works:
//  1. For each printed ingredient, look for an exact match in the master list.
//  2. If none, look for a near match (edit distance) -> that's a SPELLING_ERROR, and it still
//     counts as "present" so we don't ALSO report it as missing.
//  3. Master ingredients never matched -> INGREDIENT_MISSING.
//     Printed ingredients that match nothing -> INGREDIENT_NOT_IN_MASTER.
//  4. Order: the master positions of the matched ingredients, read in printed order,
//     must be increasing. If not -> INGREDIENT_ORDER_WRONG.
import { finding } from '../catalog.js';
import { normalize, isLikelyTypo, editDistance } from '../../../lib/text.js';

export function matchIngredients(printed, master) {
  const masterNorm = master.map(normalize);
  const used = new Set();
  const matches = []; // { printedIndex, masterIndex, kind: 'exact'|'typo' }
  const extras = [];

  // Pass 1: exact matches
  const pending = [];
  printed.forEach((p, i) => {
    const j = masterNorm.findIndex((m, k) => !used.has(k) && m === normalize(p));
    if (j >= 0) {
      used.add(j);
      matches.push({ printedIndex: i, masterIndex: j, kind: 'exact' });
    } else pending.push(i);
  });

  // Pass 2: near matches (typos) among what's left, closest first
  for (const i of pending) {
    let best = -1;
    let bestD = Infinity;
    master.forEach((m, k) => {
      if (used.has(k) || !isLikelyTypo(printed[i], m)) return;
      const d = editDistance(normalize(printed[i]), normalize(m));
      if (d < bestD) { bestD = d; best = k; }
    });
    if (best >= 0) {
      used.add(best);
      matches.push({ printedIndex: i, masterIndex: best, kind: 'typo' });
    } else extras.push(i);
  }

  const missing = master.map((_, k) => k).filter((k) => !used.has(k));
  matches.sort((a, b) => a.printedIndex - b.printedIndex);
  const order = matches.map((m) => m.masterIndex);
  const inOrder = order.every((v, i) => i === 0 || v > order[i - 1]);
  return { matches, extras, missing, inOrder };
}

export function checkIngredients({ x, product }) {
  if (x.ingredients.length === 0) {
    return [finding('1.11', 'MISSING_INGREDIENT_LIST', 'No ingredient list is printed.')];
  }
  if (!product) return [];

  const out = [];
  const { matches, extras, missing, inOrder } = matchIngredients(x.ingredients, product.ingredients);

  for (const m of matches.filter((m) => m.kind === 'typo')) {
    out.push(
      finding('2.2', 'SPELLING_ERROR',
        `Ingredient misspelled: "${x.ingredients[m.printedIndex]}" should be "${product.ingredients[m.masterIndex]}".`,
        { evidence: x.ingredients[m.printedIndex] }),
    );
  }
  for (const k of missing) {
    out.push(finding('1.11', 'INGREDIENT_MISSING', `Ingredient "${product.ingredients[k]}" (position ${k + 1} in the master) is missing from the list.`));
  }
  for (const i of extras) {
    out.push(finding('1.11', 'INGREDIENT_NOT_IN_MASTER', `"${x.ingredients[i]}" is listed but is not an ingredient of this product.`, { evidence: x.ingredients[i] }));
  }
  if (!inOrder) {
    out.push(
      finding('1.11', 'INGREDIENT_ORDER_WRONG',
        `Ingredients are not in master order. Expected: ${product.ingredients.join(', ')}.`,
        { evidence: x.ingredients.join(', ') }),
    );
  }
  return out;
}

// Headings we expect to see on a pack. A printed heading that is a near miss of one of these is a typo.
const KNOWN_HEADINGS = ['DIRECTIONS', 'DIRECTIONS FOR USE', 'INGREDIENTS', 'CAUTION', 'CAUTIONS', 'WARNINGS', 'HOW TO USE'];

export function checkHeadings({ x }) {
  const out = [];
  for (const h of x.sectionHeadings) {
    if (KNOWN_HEADINGS.some((k) => normalize(k) === normalize(h))) continue;
    const close = KNOWN_HEADINGS.find((k) => isLikelyTypo(h, k));
    if (close) {
      out.push(finding('2.2', 'SPELLING_ERROR', `Section heading misspelled: "${h}" should be "${close}".`, { evidence: h }));
    }
  }
  return out;
}
