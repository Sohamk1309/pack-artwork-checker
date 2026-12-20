// Loads product_master.csv into plain objects the rule engine can use.
// The CSV stores lists as "a; b; c". We split them into arrays here, once,
// so no other code has to know about the CSV format.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { REPO_ROOT } from '../config/env.js';

export const PRODUCT_MASTER_PATH = path.join(REPO_ROOT, 'data', 'product_master.csv');

const splitList = (s) =>
  String(s ?? '')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean);

/** "30 ml" -> { value: 30, unit: "ml" } */
export function parseQuantity(text) {
  const m = String(text ?? '').match(/([\d.]+)\s*(ml|l|g|kg)\b/i);
  return m ? { value: Number(m[1]), unit: m[2].toLowerCase() } : null;
}

export function rowToProduct(row) {
  return {
    code: row.product_code,
    name: row.product_name,
    variant: row.variant,
    netQuantity: row.net_quantity, // "30 ml"
    netQuantityParsed: parseQuantity(row.net_quantity),
    mrp: Number(row.mrp_inr),
    ingredients: splitList(row.ingredients_in_order),
    approvedClaims: splitList(row.approved_claims),
  };
}

export function loadProductsFromCsv(csvText) {
  const rows = parse(csvText, { columns: true, skip_empty_lines: true, trim: true });
  return rows.map(rowToProduct);
}

export function loadProductMaster(file = PRODUCT_MASTER_PATH) {
  return loadProductsFromCsv(fs.readFileSync(file, 'utf8'));
}
