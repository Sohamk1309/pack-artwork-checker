// Turns Gemini's raw JSON into a predictable shape with safe defaults.
// Why: even with a schema, an AI response can omit optional fields or return
// odd values. The rule engine should never crash on `undefined.present`.
import { parseQuantity } from '../../data/products.js';

const obj = (v) => (v && typeof v === 'object' ? v : {});
const arr = (v) => (Array.isArray(v) ? v.filter((x) => x !== null && x !== undefined) : []);
const strOrNull = (v) => (v === null || v === undefined || String(v).trim() === '' ? null : String(v).trim());
const numOrNull = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);

/** Pull a rupee value out of "MRP Rs 649.00" / "₹649" if the model didn't give `value`. */
export function parseRupees(text) {
  const m = String(text ?? '').replace(/,/g, '').match(/(?:rs\.?|₹|inr)\s*([\d.]+)/i);
  return m ? Number(m[1]) : null;
}

export function normalizeExtraction(raw) {
  const r = obj(raw);
  const mrp = obj(r.mrp);
  const mrpText = strOrNull(mrp.text);
  const sizes = obj(r.size_comparison);

  return {
    productName: strOrNull(r.product_name),
    variant: strOrNull(r.variant),
    netQuantityMentions: arr(r.net_quantity_mentions).map((m) => ({
      text: strOrNull(m.text),
      panel: m.panel === 'front' ? 'front' : 'back',
      fontSizePx: numOrNull(m.font_size_px),
      parsed: parseQuantity(m.text),
    })),
    mrp: {
      present: Boolean(mrp.present ?? mrpText),
      text: mrpText,
      value: numOrNull(mrp.value) ?? parseRupees(mrpText),
      fontSizePx: numOrNull(mrp.font_size_px),
    },
    taxInclusive: {
      present: Boolean(obj(r.tax_inclusive).present),
      text: strOrNull(obj(r.tax_inclusive).text),
      nextToMrp: Boolean(obj(r.tax_inclusive).next_to_mrp),
    },
    batch: {
      present: Boolean(obj(r.batch).present),
      label: strOrNull(obj(r.batch).label),
      value: strOrNull(obj(r.batch).value),
    },
    mfgDate: {
      present: Boolean(obj(r.mfg_date).present),
      label: strOrNull(obj(r.mfg_date).label),
      text: strOrNull(obj(r.mfg_date).text),
    },
    expiry: {
      present: Boolean(obj(r.expiry).present),
      label: strOrNull(obj(r.expiry).label),
      text: strOrNull(obj(r.expiry).text),
    },
    manufacturer: {
      present: Boolean(obj(r.manufacturer).present),
      name: strOrNull(obj(r.manufacturer).name),
      address: strOrNull(obj(r.manufacturer).address),
    },
    marketedBy: strOrNull(r.marketed_by),
    licenceNumber: {
      present: Boolean(obj(r.licence_number).present),
      value: strOrNull(obj(r.licence_number).value),
    },
    customerCare: {
      email: strOrNull(obj(r.customer_care).email),
      phone: strOrNull(obj(r.customer_care).phone),
    },
    sectionHeadings: arr(r.section_headings).map(String),
    ingredients: arr(r.ingredients).map((s) => String(s).trim().replace(/\.$/, '')).filter(Boolean),
    ingredientsFontSizePx: numOrNull(r.ingredients_font_size_px),
    claims: arr(r.claims).map(String),
    directions: { present: Boolean(obj(r.directions).present), text: strOrNull(obj(r.directions).text) },
    cautions: { present: Boolean(obj(r.cautions).present), text: strOrNull(obj(r.cautions).text) },
    sizeComparison: {
      mrpVsIngredients: sizes.mrp_vs_ingredients ?? 'absent',
      netQuantityVsIngredients: sizes.net_quantity_vs_ingredients ?? 'absent',
    },
    otherText: arr(r.other_text).map(String),
  };
}
