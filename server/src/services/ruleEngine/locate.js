// Where on the pack is each problem? ("exactly what's wrong and where", from the brief)
//
// The checks decide WHAT is wrong. This module adds WHERE, using the panel the AI reported for each
// part of the label. Keeping it separate means no check has to know about layout.
//   "Back panel, price block"   for a wrong MRP
//   "Front panel, claims"       for a banned claim
//   "Not printed on either panel" for something missing
import { normalize } from '../../lib/text.js';

const PANEL = { front: 'Front panel', back: 'Back panel', both: 'Front and back panels' };

export function at(panel, part) {
  return panel ? `${PANEL[panel]}, ${part}` : part.charAt(0).toUpperCase() + part.slice(1);
}

const MISSING = 'Not printed on either panel';
const same = (a, b) => a && b && normalize(a) === normalize(b);

function netQuantityPanels(x, evidence) {
  const hits = x.netQuantityMentions.filter((m) => !evidence || same(m.text, evidence) || normalize(evidence).includes(normalize(m.parsed ? `${m.parsed.value} ${m.parsed.unit}` : m.text)));
  const panels = [...new Set((hits.length ? hits : x.netQuantityMentions).map((m) => m.panel))];
  return panels.length === 2 ? 'both' : panels[0] ?? null;
}

function claimLocation(x, evidence) {
  if (x.claims.some((c) => same(c, evidence))) return at(x.claimsPanel, 'claims');
  if (same(x.variant, evidence)) return at(x.productNamePanel, 'line under the product name');
  return at(null, 'other printed text');
}

/** @returns {string|null} a short "where" for one finding */
export function locate(f, x) {
  const t = f.errorType;
  if (t.startsWith('MISSING_') && !['MISSING_TAX_INCLUSIVE_TEXT'].includes(t)) return MISSING;

  switch (t) {
    case 'PRODUCT_NAME_MISMATCH':
    case 'UNKNOWN_PRODUCT':
      return at(x.productNamePanel, 'product name');
    case 'SPELLING_ERROR':
      if (same(f.evidence, x.productName)) return at(x.productNamePanel, 'product name');
      if (x.ingredients.some((i) => same(i, f.evidence))) return at(x.ingredientsPanel, 'ingredients list');
      if (x.sectionHeadings.some((h) => same(h, f.evidence))) return at(x.ingredientsPanel, `"${f.evidence}" heading`);
      return null;
    case 'NET_QUANTITY_FORMAT':
    case 'NET_QUANTITY_WRONG_UNIT':
    case 'NET_QUANTITY_MISMATCH':
    case 'NET_QUANTITY_TEXT_TOO_SMALL':
    case 'NET_QUANTITY_MAYBE_SMALL':
      return at(netQuantityPanels(x, f.evidence), 'net quantity');
    case 'MRP_MISMATCH':
    case 'MRP_FORMAT':
    case 'MRP_TEXT_TOO_SMALL':
    case 'MRP_TEXT_MAYBE_SMALL':
      return at(x.mrp.panel, 'price block');
    case 'MISSING_TAX_INCLUSIVE_TEXT':
    case 'TAX_TEXT_NOT_NEXT_TO_MRP':
      return at(x.mrp.panel, 'next to the MRP');
    case 'BATCH_LABEL_INCORRECT':
      return at(x.batch.panel, 'batch number line');
    case 'MFG_DATE_FORMAT':
      return at(x.mfgDate.panel, 'manufacturing date');
    case 'EXPIRY_LABEL_INCORRECT':
    case 'EXPIRY_DATE_FORMAT':
    case 'EXPIRY_BEFORE_MFG_DATE':
      return at(x.expiry.panel, 'expiry date');
    case 'MANUFACTURER_PIN_MISSING':
      return at(x.manufacturer.panel, 'manufacturer address');
    case 'CUSTOMER_CARE_INCOMPLETE':
      return at(x.customerCare.panel, 'customer care details');
    case 'INGREDIENT_NOT_IN_MASTER':
    case 'INGREDIENT_ORDER_WRONG':
      return at(x.ingredientsPanel, 'ingredients list');
    case 'MEDICAL_CLAIM':
    case 'ABSOLUTE_CLAIM':
    case 'UNAPPROVED_CLAIM':
    case 'UNVERIFIED_CLAIM':
      return claimLocation(x, f.evidence);
    default:
      return null;
  }
}
