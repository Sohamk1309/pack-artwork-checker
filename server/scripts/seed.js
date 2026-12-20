#!/usr/bin/env node
// Loads the product master and the demo team into MongoDB. Safe to run again (upserts).
//
//   SEED_PASSWORD='something-long' npm run seed
//
// The password comes from the environment, never from the repo. Reviewer logins go in the
// challenge portal's reviewer-access field.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDb } from '../src/db.js';
import { loadProductMaster } from '../src/data/products.js';
import { Product } from '../src/models/Product.js';
import { User } from '../src/models/User.js';

// One person per role, plus a second design lead so a lead's own upload can be approved by someone else.
export const TEAM = [
  { name: 'Dia Sharma', email: 'designer@packcheck.test', role: 'designer' },
  { name: 'Leo Fernandes', email: 'designlead@packcheck.test', role: 'design_lead' },
  { name: 'Lata Iyer', email: 'designlead2@packcheck.test', role: 'design_lead' },
  { name: 'Bina Kapoor', email: 'brand@packcheck.test', role: 'brand_manager' },
  { name: 'Rehan Qureshi', email: 'regulatory@packcheck.test', role: 'regulatory' },
  { name: 'Quinn D\'Souza', email: 'quality@packcheck.test', role: 'quality' },
  { name: 'Prakash Printworks', email: 'vendor@packcheck.test', role: 'print_vendor' },
];

const password = process.env.SEED_PASSWORD;
if (!password || password.length < 10) {
  console.error('Set SEED_PASSWORD (at least 10 characters), e.g.  SEED_PASSWORD=\'...\' npm run seed');
  process.exit(1);
}

await connectDb();

for (const p of loadProductMaster()) {
  await Product.updateOne(
    { code: p.code },
    { $set: { name: p.name, variant: p.variant, netQuantity: p.netQuantity, mrp: p.mrp, ingredients: p.ingredients, approvedClaims: p.approvedClaims } },
    { upsert: true },
  );
}
console.log('Products loaded.');

const passwordHash = await bcrypt.hash(password, 12);
for (const u of TEAM) {
  await User.updateOne({ email: u.email }, { $set: { ...u, passwordHash } }, { upsert: true });
  console.log(`  ${u.role.padEnd(14)} ${u.email}`);
}
console.log('Team loaded (all use SEED_PASSWORD).');
await mongoose.disconnect();
