// Run with: npm test
// Uses Node's built-in test runner (node:test), so there are no test dependencies.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadProductMaster } from '../src/data/products.js';
import { normalizeExtraction } from '../src/services/extractor/normalize.js';
import { runChecks } from '../src/services/ruleEngine/index.js';
import { matchProduct } from '../src/services/productMatcher.js';
import { parseMonthYear } from '../src/services/ruleEngine/checks/mandatory.js';
import { matchIngredients } from '../src/services/ruleEngine/checks/ingredients.js';
import { findTerms, MEDICAL_TERMS, ABSOLUTE_TERMS } from '../src/services/ruleEngine/checks/claims.js';
import { editDistance, isLikelyTypo } from '../src/lib/text.js';
import { toCsvRows } from '../src/services/report.js';
import { correctReading, ARTWORKS } from './fixtures.js';

const products = loadProductMaster();
const byCode = Object.fromEntries(products.map((p) => [p.code, p]));
const noJudge = async () => { throw new Error('claim judge should not be needed'); };

async function check(reading, product, judgeClaims = noJudge) {
  return runChecks({ extraction: normalizeExtraction(reading), product, judgeClaims });
}
const errorTypes = (res) => res.findings.filter((f) => f.severity === 'error').map((f) => f.errorType).sort();

describe('the 13 provided artworks', () => {
  for (const [code, a] of Object.entries(ARTWORKS)) {
    test(`${code} -> ${a.expected.length ? a.expected.join(', ') : 'NONE'}`, async () => {
      const product = byCode[a.product];
      const reading = correctReading(product);
      a.edit(reading);
      const res = await check(reading, product);
      assert.deepEqual(errorTypes(res), [...a.expected].sort());
      // Every finding cites a real rule
      for (const f of res.findings) assert.match(f.ruleId, /^\d\.\d+$/);
    });
  }
});

describe('a correct pack for every product passes (no false alarms)', () => {
  for (const p of products) {
    test(p.name, async () => {
      const res = await check(correctReading(p), p);
      assert.equal(res.summary.result, 'PASS', JSON.stringify(res.findings, null, 2));
    });
  }
});

describe('cases beyond the provided artworks', () => {
  const p = byCode.P1;

  test('ingredients in the wrong order', async () => {
    const r = correctReading(p);
    [r.ingredients[1], r.ingredients[2]] = [r.ingredients[2], r.ingredients[1]];
    assert.deepEqual(errorTypes(await check(r, p)), ['INGREDIENT_ORDER_WRONG']);
  });

  test('extra ingredient not in the master', async () => {
    const r = correctReading(p);
    r.ingredients.push('Fragrance');
    assert.deepEqual(errorTypes(await check(r, p)), ['INGREDIENT_NOT_IN_MASTER']);
  });

  test('net quantity with the right unit but wrong number', async () => {
    const r = correctReading(p);
    r.net_quantity_mentions[1].text = 'Net Qty: 50 ml';
    assert.deepEqual(errorTypes(await check(r, p)), ['NET_QUANTITY_MISMATCH']);
  });

  test('1 l equals 1000 ml (unit conversion is not a mismatch)', async () => {
    const big = { ...p, netQuantity: '1000 ml', netQuantityParsed: { value: 1000, unit: 'ml' } };
    const r = correctReading(big);
    r.net_quantity_mentions[0].text = '1 l';
    assert.deepEqual(errorTypes(await check(r, big)), []);
  });

  test('expiry before manufacturing date', async () => {
    const r = correctReading(p);
    r.expiry.text = '10/2025';
    assert.deepEqual(errorTypes(await check(r, p)), ['EXPIRY_BEFORE_MFG_DATE']);
  });

  test('manufacturer address without a PIN code', async () => {
    const r = correctReading(p);
    r.manufacturer.address = 'Plot 14, MIDC Phase 2, Taloja, Maharashtra';
    assert.deepEqual(errorTypes(await check(r, p)), ['MANUFACTURER_PIN_MISSING']);
  });

  test('price without the word MRP', async () => {
    const r = correctReading(p);
    r.mrp.text = 'Rs 649.00';
    assert.deepEqual(errorTypes(await check(r, p)), ['MRP_FORMAT']);
  });

  test('only one customer care channel is a warning, not an error', async () => {
    const r = correctReading(p);
    r.customer_care.phone = null;
    const res = await check(r, p);
    assert.equal(res.summary.result, 'PASS');
    assert.ok(res.findings.some((f) => f.errorType === 'CUSTOMER_CARE_INCOMPLETE' && f.severity === 'warning'));
  });

  test('banned word in a tagline outside the bullet points is still caught', async () => {
    const r = correctReading(p);
    r.other_text.push('Miracle glow in a bottle');
    assert.deepEqual(errorTypes(await check(r, p)), ['ABSOLUTE_CLAIM']);
  });

  test('reworded approved claim is accepted by the claim judge', async () => {
    const r = correctReading(p);
    r.claims = ['Boosts radiance', 'Non-sticky and lightweight', 'Suitable for all skin types'];
    const judge = async (claims) => claims.map((claim) => ({ claim, sameMeaning: true, reason: 'same as approved' }));
    assert.deepEqual(errorTypes(await check(r, p, judge)), []);
  });

  test('new benefit claim is rejected by the claim judge', async () => {
    const r = correctReading(p);
    r.claims.push('Removes dark spots');
    const judge = async (claims) => claims.map((claim) => ({ claim, sameMeaning: false, reason: 'new benefit' }));
    assert.deepEqual(errorTypes(await check(r, p, judge)), ['UNAPPROVED_CLAIM']);
  });

  test('if the claim judge is down, unknown claims become warnings for a human', async () => {
    const r = correctReading(p);
    r.claims.push('Removes dark spots');
    const res = await check(r, p, async () => { throw new Error('API down'); });
    assert.equal(res.summary.result, 'PASS');
    assert.ok(res.findings.some((f) => f.errorType === 'UNVERIFIED_CLAIM' && f.severity === 'warning'));
  });

  test('unknown product still gets presence checks', async () => {
    const r = correctReading(p);
    r.product_name = 'Charcoal Peel Off Mask';
    r.batch = { present: false };
    const res = await check(r, null);
    assert.deepEqual(errorTypes(res), ['MISSING_BATCH_NUMBER', 'UNKNOWN_PRODUCT']);
  });

  // Regression tests from the first real Gemini run (20 Dec): the model put the whole manufacturer block
  // in "name" with no "address" on 6 of 13 artworks, and on two it kept talking inside the field.
  test('manufacturer block read as one "name" field is not a missing address', async () => {
    const r = correctReading(p);
    r.manufacturer = { present: true, name: 'Sunline Cosmetics Pvt. Ltd., Plot 14, MIDC Phase 2, Taloja, Raigad 410208, Maharashtra' };
    assert.deepEqual(errorTypes(await check(r, p)), []);
  });

  test('AI commentary inside the manufacturer field is cut off', async () => {
    const r = correctReading(p);
    r.manufacturer = { present: true, name: 'Sunline Cosmetics Pvt. Ltd., Plot 14, MIDC Phase 2, Taloja, Raigad 410208, Maharashtra and other details if necessary, but strictly copying the text field format given below usually requires full address string here or separate. Let\'s use full address string as per schema instructions' };
    const res = await check(r, p);
    assert.deepEqual(errorTypes(res), []);
    assert.equal(normalizeExtraction(r).manufacturer.text, 'Sunline Cosmetics Pvt. Ltd., Plot 14, MIDC Phase 2, Taloja, Raigad 410208, Maharashtra');
  });

  test('new schema shape (one verbatim block) works', async () => {
    const r = correctReading(p);
    r.manufacturer = { present: true, text: 'Manufactured by: Sunline Cosmetics Pvt. Ltd., Plot 14, MIDC Phase 2, Taloja, Raigad 410208, Maharashtra' };
    assert.deepEqual(errorTypes(await check(r, p)), []);
  });

  // Regression from the e2e run: A02_v2 (normal-size MRP) was read as "smaller" at 91% of the ingredient size.
  test('MRP at 91% of ingredient size, model says "smaller": warning only, not a failure', async () => {
    const r = correctReading(p);
    r.mrp.font_size_px = 11;
    r.ingredients_font_size_px = 12;
    r.size_comparison.mrp_vs_ingredients = 'smaller';
    const res = await check(r, p);
    assert.equal(res.summary.result, 'PASS');
    assert.ok(res.findings.some((f) => f.errorType === 'MRP_TEXT_MAYBE_SMALL' && f.severity === 'warning'));
  });

  test('MRP clearly smaller (40%) is an error even if the model calls it "similar"', async () => {
    const r = correctReading(p);
    r.mrp.font_size_px = 5;
    r.size_comparison.mrp_vs_ingredients = 'similar';
    assert.deepEqual(errorTypes(await check(r, p)), ['MRP_TEXT_TOO_SMALL']);
  });

  test('no size measured but the model says "smaller": still an error', async () => {
    const r = correctReading(p);
    r.mrp.font_size_px = null;
    r.size_comparison.mrp_vs_ingredients = 'smaller';
    assert.deepEqual(errorTypes(await check(r, p)), ['MRP_TEXT_TOO_SMALL']);
  });

  test('company name with no address is still caught', async () => {
    const r = correctReading(p);
    r.manufacturer = { present: true, text: 'Sunline Cosmetics Pvt. Ltd.' };
    assert.deepEqual(errorTypes(await check(r, p)), ['MISSING_MANUFACTURER_ADDRESS']);
  });

  test('an incomplete AI response does not crash the engine', async () => {
    const res = await check({ product_name: 'Red Vine Face Serum' }, p);
    assert.equal(res.summary.result, 'FAIL');
    assert.ok(res.findings.length > 5);
  });
});

describe('where on the pack (brief: "exactly what\'s wrong and where")', () => {
  async function findingsFor(code) {
    const a = ARTWORKS[code];
    const product = byCode[a.product];
    const r = correctReading(product);
    a.edit(r);
    return (await check(r, product)).findings.filter((f) => f.severity === 'error');
  }

  test('A02 wrong MRP is located in the back panel price block', async () => {
    assert.equal((await findingsFor('A02'))[0].location, 'Back panel, price block');
  });
  test('A04 banned claims are located in the front panel claims', async () => {
    for (const f of await findingsFor('A04')) assert.equal(f.location, 'Front panel, claims');
  });
  test('A03 missing net quantity says it is on neither panel', async () => {
    assert.equal((await findingsFor('A03'))[0].location, 'Not printed on either panel');
  });
  test('A07 typos are located in the product name, ingredients and heading', async () => {
    const locs = (await findingsFor('A07')).map((f) => f.location).sort();
    assert.deepEqual(locs, ['Back panel, "DIRECTONS" heading', 'Back panel, ingredients list', 'Front panel, product name']);
  });
  test('A09 wrong unit is on both panels', async () => {
    assert.equal((await findingsFor('A09'))[0].location, 'Front and back panels, net quantity');
  });
  test('the CSV detail includes the location', async () => {
    const rows = toCsvRows('A02', await findingsFor('A02'));
    assert.match(rows[0].detail, /^\[Rule 1\.3\] Back panel, price block: MRP printed/);
  });
  test('without panel information the part of the label is still named', async () => {
    const p = byCode.P2;
    const r = correctReading(p);
    delete r.mrp.panel;
    r.mrp.value = 499;
    const res = await check(r, p);
    assert.equal(res.findings[0].location, 'Price block');
  });
});

describe('helpers', () => {
  test('edit distance', () => {
    assert.equal(editDistance('Niacinamde', 'Niacinamide'), 1);
    assert.ok(isLikelyTypo('DIRECTONS', 'DIRECTIONS'));
    assert.ok(!isLikelyTypo('Glycerin', 'Biotin'));
  });

  test('month/year parsing', () => {
    assert.deepEqual(parseMonthYear('11/2026'), { month: 11, year: 2026 });
    assert.deepEqual(parseMonthYear('Nov 2026'), { month: 11, year: 2026 });
    assert.equal(parseMonthYear('2026'), null);
  });

  test('banned terms use whole words only', () => {
    assert.deepEqual(findTerms('Cures hair fall', MEDICAL_TERMS), ['cures']);
    assert.deepEqual(findTerms('Pretreatment primer', MEDICAL_TERMS), []);
    assert.deepEqual(findTerms('10% Niacinamide', ABSOLUTE_TERMS), []);
    assert.deepEqual(findTerms('100% natural', ABSOLUTE_TERMS), ['100%']);
  });

  test('approved "clinically proven" is allowed when it is an approved claim', () => {
    assert.deepEqual(findTerms('Clinically proven', MEDICAL_TERMS, ['Clinically proven']), []);
  });

  test('ingredient matching treats a typo as present, not missing', () => {
    const r = matchIngredients(['Aqua', 'Niacinamde'], ['Aqua', 'Niacinamide']);
    assert.equal(r.missing.length, 0);
    assert.equal(r.matches[1].kind, 'typo');
  });

  test('misspelled product name still finds its product', () => {
    assert.equal(matchProduct('10% Niacinamde Face Serum', products).product.code, 'P3');
    assert.equal(matchProduct('Charcoal Peel Off Mask', products).product, null);
  });

  test('CSV: clean artwork gets one NONE row', () => {
    assert.deepEqual(toCsvRows('A01', [{ severity: 'warning' }]).map((r) => r.error_type), ['NONE']);
  });
});
