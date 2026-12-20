// Single source of truth for the rules in data/rules.md.
// Every finding the engine produces references one of these IDs, which satisfies
// the brief's "every automated finding must say which rule it relates to".
//
// To add a rule in the interview: add it here, then add a check that uses it.

export const RULES = {
  '1.1': 'Product name must match the product master',
  '1.2': 'Net quantity (number + correct unit) must match the product master',
  '1.3': 'MRP written as "MRP Rs X" and matching the product master',
  '1.4': '"Inclusive of all taxes" next to the MRP',
  '1.5': 'Batch number labelled "Batch No."',
  '1.6': 'Manufacturing date (month and year)',
  '1.7': 'Expiry: "Use before" or "Expiry" with month and year',
  '1.8': 'Manufacturer name and full address including PIN code',
  '1.9': 'Manufacturing licence number',
  '1.10': 'Customer care details (email or phone, preferably both)',
  '1.11': 'Full ingredient list, same ingredients in the same order as the master',
  '1.12': 'Directions for use and cautions',
  '2.1': 'MRP and net quantity at least as large as the ingredient list text',
  '2.2': 'Correct spelling of product name, ingredients and section headings',
  '3.1': 'Only approved claims (or the same meaning in other words)',
  '3.2': 'No medical or therapeutic words',
  '3.3': 'No absolute or guarantee words',
};

/** severity: "error" blocks printing; "warning" is shown to reviewers but doesn't fail the check. */
export function finding(ruleId, errorType, detail, { severity = 'error', evidence = null } = {}) {
  if (!RULES[ruleId]) throw new Error(`Unknown rule id ${ruleId}`);
  return { ruleId, ruleTitle: RULES[ruleId], errorType, severity, detail, evidence };
}
