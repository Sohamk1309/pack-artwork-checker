// Rule 1.1 (name matches master) and rule 2.2 for the product name (spelling).
// Decision: a near-miss ("Niacinamde") is reported as a SPELLING_ERROR, not also as a
// name mismatch. One problem = one finding, so reviewers aren't flooded with duplicates.
import { finding } from '../catalog.js';
import { normalize, isLikelyTypo, wordDiffs } from '../../../lib/text.js';

export function checkIdentity({ x, product }) {
  if (!product) return []; // unknown product is handled once in the engine
  if (!x.productName) {
    return [finding('1.1', 'MISSING_PRODUCT_NAME', `Product name not found on the pack (expected "${product.name}").`)];
  }
  if (normalize(x.productName) === normalize(product.name)) return [];

  if (isLikelyTypo(x.productName, product.name)) {
    const diffs = wordDiffs(x.productName, product.name);
    const what = diffs.length
      ? diffs.map((d) => `"${d.printed}" should be "${d.correct}"`).join(', ')
      : `printed "${x.productName}"`;
    return [
      finding('2.2', 'SPELLING_ERROR', `Product name misspelled: ${what} (expected "${product.name}").`, {
        evidence: x.productName,
      }),
    ];
  }
  return [
    finding('1.1', 'PRODUCT_NAME_MISMATCH', `Product name printed as "${x.productName}" but the master says "${product.name}".`, {
      evidence: x.productName,
    }),
  ];
}
