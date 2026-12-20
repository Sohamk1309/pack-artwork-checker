// Works out which product an artwork is for, from the name Gemini read off it.
// Used when an artwork is uploaded without choosing a product, and as a cross-check
// when one was chosen. Fuzzy, so a misspelled name ("Niacinamde") still finds its product.
import { similarity } from '../lib/text.js';

export const MATCH_THRESHOLD = 0.75;

export function matchProduct(extractedName, products) {
  if (!extractedName) return { product: null, score: 0 };
  let best = null;
  let bestScore = 0;
  for (const p of products) {
    const score = similarity(extractedName, p.name);
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return bestScore >= MATCH_THRESHOLD ? { product: best, score: bestScore } : { product: null, score: bestScore };
}
