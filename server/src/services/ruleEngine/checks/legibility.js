// Rule 2.1: MRP and net quantity must be printed at least as large as the ingredient text.
//
// Font size is the one thing we can only estimate from an image, so this check uses two signals
// from the AI reading: an estimated pixel height, and a by-eye "larger / similar / smaller" call.
// We flag when the model says "smaller" AND the measured sizes don't contradict it,
// or when the measured size is clearly smaller on its own (under 75%).
// The thresholds are deliberately conservative: a false alarm on a correct pack wastes a reviewer's time.
import { finding } from '../catalog.js';

export const CLEARLY_SMALLER_RATIO = 0.75;

function isTooSmall(sizePx, ingredientsPx, comparison) {
  const ratio = sizePx && ingredientsPx ? sizePx / ingredientsPx : null;
  if (ratio !== null && ratio < CLEARLY_SMALLER_RATIO) return { tooSmall: true, ratio };
  if (comparison === 'smaller' && (ratio === null || ratio < 1)) return { tooSmall: true, ratio };
  return { tooSmall: false, ratio };
}

const describe = (ratio) => (ratio ? ` (about ${Math.round(ratio * 100)}% of the ingredient text size)` : '');

export function checkLegibility({ x }) {
  const out = [];
  const ing = x.ingredientsFontSizePx;

  if (x.mrp.present) {
    const r = isTooSmall(x.mrp.fontSizePx, ing, x.sizeComparison.mrpVsIngredients);
    if (r.tooSmall) {
      out.push(finding('2.1', 'MRP_TEXT_TOO_SMALL', `MRP "${x.mrp.text ?? ''}" is printed smaller than the ingredient list${describe(r.ratio)}.`, { evidence: x.mrp.text }));
    }
  }

  if (x.netQuantityMentions.length) {
    // The rule is met if at least one mention (usually the front panel) is large enough.
    const largest = Math.max(...x.netQuantityMentions.map((m) => m.fontSizePx ?? 0)) || null;
    const r = isTooSmall(largest, ing, x.sizeComparison.netQuantityVsIngredients);
    if (r.tooSmall) {
      out.push(finding('2.1', 'NET_QUANTITY_TEXT_TOO_SMALL', `Net quantity is printed smaller than the ingredient list${describe(r.ratio)}.`));
    }
  }
  return out;
}
