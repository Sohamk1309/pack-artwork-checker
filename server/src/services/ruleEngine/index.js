// The rule engine: takes what Gemini read off the artwork plus the product master,
// and returns a list of findings. No database, no HTTP; just input -> output.
// That makes it fast, repeatable and fully unit-testable.
import { finding } from './catalog.js';
import { checkIdentity } from './checks/identity.js';
import { checkNetQuantity, checkPrice } from './checks/quantityPrice.js';
import { checkMandatory } from './checks/mandatory.js';
import { checkIngredients, checkHeadings } from './checks/ingredients.js';
import { checkLegibility } from './checks/legibility.js';
import { checkClaims } from './checks/claims.js';
import { locate } from './locate.js';

// Order here = order findings appear in the report (roughly the order of rules.md).
const CHECKS = [checkIdentity, checkNetQuantity, checkPrice, checkMandatory, checkIngredients, checkHeadings, checkLegibility, checkClaims];

/**
 * @param {object}   args
 * @param {object}   args.extraction   normalised output of the extractor
 * @param {object?}  args.product      product master row, or null if unknown
 * @param {Function?} args.judgeClaims async (claims, approved) => [{claim, sameMeaning, reason}]
 */
export async function runChecks({ extraction, product, judgeClaims = null }) {
  const ctx = { x: extraction, product, judgeClaims };
  const findings = [];

  if (!product) {
    findings.push(
      finding('1.1', 'UNKNOWN_PRODUCT', `"${extraction.productName ?? 'Unnamed product'}" doesn't match any product in the master, so values can't be compared. Presence checks still ran.`),
    );
  }

  for (const check of CHECKS) {
    findings.push(...(await check(ctx)));
  }

  // Add WHERE on the pack each problem is (see locate.js).
  for (const f of findings) f.location = locate(f, extraction);

  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.length - errors;
  return {
    findings,
    summary: {
      errors,
      warnings,
      // "PASS" only means the automated check found no blocking problems.
      // It never means "ready to print": that needs all five human approvals.
      result: errors === 0 ? 'PASS' : 'FAIL',
    },
  };
}
