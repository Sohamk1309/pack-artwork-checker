// Test fixtures: what a correct Gemini reading of each artwork looks like.
// `correctReading(product)` builds the reading of a perfect pack for that product,
// then each artwork applies only the differences actually printed on it.
// These were written by reading the 13 images by hand, so the tests double as our answer key.

export function correctReading(p) {
  return {
    product_name: p.name,
    product_name_panel: 'front',
    ingredients_panel: 'back',
    claims_panel: 'front',
    variant: p.variant,
    net_quantity_mentions: [
      { text: p.netQuantity, panel: 'front', font_size_px: 18 },
      { text: `Net Qty: ${p.netQuantity}`, panel: 'back', font_size_px: 12 },
    ],
    mrp: { present: true, text: `MRP Rs ${p.mrp}.00`, value: p.mrp, font_size_px: 15, panel: 'back' },
    tax_inclusive: { present: true, text: '(Inclusive of all taxes)', next_to_mrp: true },
    batch: { present: true, label: 'Batch No.', value: 'PGB2611A', panel: 'back' },
    mfg_date: { present: true, label: 'Mfg. Date', text: '11/2026' },
    expiry: { present: true, label: 'Use before', text: '10/2028', panel: 'back' },
    manufacturer: {
      present: true,
      name: 'Sunline Cosmetics Pvt. Ltd.',
      address: 'Plot 14, MIDC Phase 2, Taloja, Raigad 410208, Maharashtra',
    },
    marketed_by: 'Pilgrim (mock), 5th Floor, Sample Business Park, Andheri East, Mumbai 400069',
    licence_number: { present: true, value: 'MH/COS/2024/1187' },
    customer_care: { email: 'care@example.com', phone: '1800-000-0000' },
    section_headings: ['DIRECTIONS', 'INGREDIENTS', 'CAUTION'],
    ingredients: [...p.ingredients],
    ingredients_font_size_px: 12,
    claims: [...p.approvedClaims],
    directions: { present: true, text: 'Apply 2-3 drops on clean skin or scalp. Use daily. For external use only.' },
    cautions: { present: true, text: 'Do a patch test before use. Avoid contact with eyes.' },
    size_comparison: { mrp_vs_ingredients: 'larger', net_quantity_vs_ingredients: 'larger' },
    other_text: ['PILGRIM'],
  };
}

const front = (r) => r.net_quantity_mentions.filter((m) => m.panel === 'front');

// artwork -> { product, edit(reading), expected: [error types] }
export const ARTWORKS = {
  A01: { product: 'P1', edit: () => {}, expected: [] },

  A02: {
    product: 'P2',
    edit: (r) => { r.mrp.text = 'MRP Rs 499.00'; r.mrp.value = 499; },
    expected: ['MRP_MISMATCH'],
  },

  A02_v2: { product: 'P2', edit: () => {}, expected: [] },

  A03: {
    product: 'P3',
    edit: (r) => { r.net_quantity_mentions = []; r.size_comparison.net_quantity_vs_ingredients = 'absent'; },
    expected: ['MISSING_NET_QUANTITY'],
  },

  A04: {
    product: 'P7',
    edit: (r) => { r.claims.push('Cures hair fall in 2 weeks', '100% guaranteed results'); },
    expected: ['MEDICAL_CLAIM', 'ABSOLUTE_CLAIM'],
  },

  A05: {
    product: 'P8',
    edit: (r) => { r.ingredients = r.ingredients.filter((i) => i !== 'Ascorbyl Glucoside'); },
    expected: ['INGREDIENT_MISSING'],
  },

  A06: {
    product: 'P4',
    edit: (r) => {
      r.batch = { present: false, label: null, value: null };
      r.expiry = { present: false, label: null, text: null };
    },
    expected: ['MISSING_BATCH_NUMBER', 'MISSING_EXPIRY'],
  },

  A07: {
    product: 'P3',
    edit: (r) => {
      r.product_name = '10% Niacinamde Face Serum';
      r.ingredients = r.ingredients.map((i) => (i === 'Niacinamide' ? 'Niacinamde' : i));
      r.section_headings = ['DIRECTONS', 'INGREDIENTS', 'CAUTION'];
    },
    expected: ['SPELLING_ERROR', 'SPELLING_ERROR', 'SPELLING_ERROR'],
  },

  A08: { product: 'P6', edit: () => {}, expected: [] },

  A09: {
    product: 'P2',
    edit: (r) => {
      r.net_quantity_mentions = [
        { text: '200 g', panel: 'front', font_size_px: 18 },
        { text: 'Net Qty: 200 g', panel: 'back', font_size_px: 12 },
      ];
    },
    expected: ['NET_QUANTITY_WRONG_UNIT'],
  },

  A10: {
    product: 'P5',
    edit: (r) => {
      r.manufacturer = { present: false, name: null, address: null };
      r.licence_number = { present: false, value: null };
      r.customer_care = { email: null, phone: null };
    },
    expected: ['MISSING_MANUFACTURER_DETAILS', 'MISSING_LICENCE_NUMBER', 'MISSING_CUSTOMER_CARE'],
  },

  A11: {
    product: 'P1',
    edit: (r) => {
      r.mrp = { present: true, text: 'MRP Rs 649.00', value: 649, font_size_px: 5 };
      r.tax_inclusive = { present: false, text: null, next_to_mrp: false };
      r.size_comparison.mrp_vs_ingredients = 'smaller';
    },
    expected: ['MISSING_TAX_INCLUSIVE_TEXT', 'MRP_TEXT_TOO_SMALL'],
  },

  A12: { product: 'P8', edit: () => {}, expected: [] },
};

export { front };
