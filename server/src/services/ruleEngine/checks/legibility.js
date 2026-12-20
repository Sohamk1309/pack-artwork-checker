// Rule 2.1: MRP and net quantity must be printed at least as large as the ingredient text.
//
// Font size is the one thing we can only estimate from an image. The AI gives us two signals:
// an estimated pixel height for each text, and a by-eye "larger / similar / smaller" call.
//
// Lesson from the first real run: the by-eye call is noisy. On A02_v2 the model said "smaller" while
// its own measurement put the MRP at 91% of the ingredient size (normal print). The genuinely tiny MRP
// on A11 measured about 40%. So the measured ratio decides; the by-eye call only adds a warning:
//   ratio < 75%                          -> error   (clearly smaller)
//   75%–100% and the model says smaller  -> warning (borderline; a reviewer should look)
//   no measurement, model says smaller   -> error   (don't silently miss a real case)
import { finding } from '../catalog.js';

export const CLEARLY_SMALLER_RATIO = 0.75;

/** @returns {'error' | 'warning' | null} */
export function sizeVerdict(sizePx, ingredientsPx, comparison) {
  const ratio = sizePx && ingredientsPx ? sizePx / ingredientsPx : null;
  if (ratio !== null) {
    if (ratio < CLEARLY_SMALLER_RATIO) return { level: 'error', ratio };
    if (ratio < 1 && comparison === 'smaller') return { level: 'warning', ratio };
    return { level: null, ratio };
  }
  return { level: comparison === 'smaller' ? 'error' : null, ratio };
}

const describe = (ratio) => (ratio ? ` (about ${Math.round(ratio * 100)}% of the ingredient text size)` : '');

export function checkLegibility({ x }) {
  const out = [];
  const ing = x.ingredientsFontSizePx;

  if (x.mrp.present) {
    const v = sizeVerdict(x.mrp.fontSizePx, ing, x.sizeComparison.mrpVsIngredients);
    if (v.level === 'error') {
      out.push(finding('2.1', 'MRP_TEXT_TOO_SMALL', `MRP "${x.mrp.text ?? ''}" is printed smaller than the ingredient list${describe(v.ratio)}.`, { evidence: x.mrp.text }));
    } else if (v.level === 'warning') {
      out.push(finding('2.1', 'MRP_TEXT_MAYBE_SMALL', `MRP may be slightly smaller than the ingredient list${describe(v.ratio)}. Check the print proof.`, { severity: 'warning', evidence: x.mrp.text }));
    }
  }

  if (x.netQuantityMentions.length) {
    // The rule is met if at least one mention (usually the front panel) is large enough.
    const largest = Math.max(...x.netQuantityMentions.map((m) => m.fontSizePx ?? 0)) || null;
    const v = sizeVerdict(largest, ing, x.sizeComparison.netQuantityVsIngredients);
    if (v.level === 'error') {
      out.push(finding('2.1', 'NET_QUANTITY_TEXT_TOO_SMALL', `Net quantity is printed smaller than the ingredient list${describe(v.ratio)}.`));
    } else if (v.level === 'warning') {
      out.push(finding('2.1', 'NET_QUANTITY_MAYBE_SMALL', `Net quantity may be slightly smaller than the ingredient list${describe(v.ratio)}. Check the print proof.`, { severity: 'warning' }));
    }
  }
  return out;
}
