// Rules 1.2 (net quantity), 1.3 (MRP) and 1.4 ("Inclusive of all taxes").
import { finding } from '../catalog.js';

const LIQUID = new Set(['ml', 'l']);
const toBase = ({ value, unit }) => (unit === 'l' || unit === 'kg' ? value * 1000 : value); // ml or g
const kind = (unit) => (LIQUID.has(unit) ? 'liquid (ml / l)' : 'solid (g / kg)');

export function checkNetQuantity({ x, product }) {
  const mentions = x.netQuantityMentions;
  if (mentions.length === 0) {
    const expected = product ? ` Expected "${product.netQuantity}".` : '';
    return [finding('1.2', 'MISSING_NET_QUANTITY', `No net quantity is printed on the front or back panel.${expected}`)];
  }
  if (!product) return [];

  const expected = product.netQuantityParsed;
  const out = [];
  const seen = new Set(); // report each distinct problem once, even if printed on both panels
  for (const m of mentions) {
    const key = (type) => `${type}:${m.text}`;
    if (!m.parsed) {
      if (!seen.has(key('FORMAT'))) {
        out.push(finding('1.2', 'NET_QUANTITY_FORMAT', `Net quantity "${m.text}" (${m.panel}) is not a number with a unit.`, { evidence: m.text }));
        seen.add(key('FORMAT'));
      }
      continue;
    }
    const printedIsLiquid = LIQUID.has(m.parsed.unit);
    const expectedIsLiquid = LIQUID.has(expected.unit);
    if (printedIsLiquid !== expectedIsLiquid) {
      const k = `UNIT:${m.parsed.value}${m.parsed.unit}`;
      if (!seen.has(k)) {
        out.push(
          finding('1.2', 'NET_QUANTITY_WRONG_UNIT',
            `Net quantity printed as "${m.parsed.value} ${m.parsed.unit}" but this product is a ${kind(expected.unit)}; master says "${product.netQuantity}".`,
            { evidence: m.text }),
        );
        seen.add(k);
      }
    } else if (toBase(m.parsed) !== toBase(expected)) {
      const k = `VALUE:${m.parsed.value}${m.parsed.unit}`;
      if (!seen.has(k)) {
        out.push(
          finding('1.2', 'NET_QUANTITY_MISMATCH',
            `Net quantity printed as "${m.parsed.value} ${m.parsed.unit}" (${m.panel}) but master says "${product.netQuantity}".`,
            { evidence: m.text }),
        );
        seen.add(k);
      }
    }
  }
  return out;
}

export function checkPrice({ x, product }) {
  const out = [];
  const { mrp, taxInclusive } = x;

  if (!mrp.present) {
    const expected = product ? ` Expected "MRP Rs ${product.mrp}".` : '';
    out.push(finding('1.3', 'MISSING_MRP', `No MRP is printed.${expected}`));
  } else {
    if (mrp.value === null) {
      out.push(finding('1.3', 'MRP_FORMAT', `MRP text "${mrp.text}" has no readable rupee amount.`, { evidence: mrp.text }));
    } else if (product && Math.abs(mrp.value - product.mrp) > 0.001) {
      out.push(
        finding('1.3', 'MRP_MISMATCH', `MRP printed as Rs ${mrp.value} but the master says Rs ${product.mrp}.`, { evidence: mrp.text }),
      );
    }
    if (mrp.text && !/mrp/i.test(mrp.text)) {
      out.push(finding('1.3', 'MRP_FORMAT', `Price "${mrp.text}" is not labelled "MRP" (must read "MRP Rs X").`, { evidence: mrp.text }));
    }
  }

  if (!taxInclusive.present) {
    out.push(finding('1.4', 'MISSING_TAX_INCLUSIVE_TEXT', '"Inclusive of all taxes" is not printed next to the MRP.'));
  } else if (mrp.present && !taxInclusive.nextToMrp) {
    // Position is an AI judgement, so this is a warning for the reviewer, not a hard fail.
    out.push(
      finding('1.4', 'TAX_TEXT_NOT_NEXT_TO_MRP', '"Inclusive of all taxes" is printed, but not next to the MRP.', { severity: 'warning' }),
    );
  }
  return out;
}
