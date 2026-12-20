#!/usr/bin/env node
// One-off cleanup: the first seed run wrote into the cluster's default "test" database (the URI had
// no database name), which belongs to another project. This removes ONLY what our seed added there:
//   - users whose email ends in @packcheck.test
//   - products whose code AND name match our product master exactly
// Nothing else in "test" is touched. Run with --dry-run first to see what would be removed.
//
//   node scripts/cleanupTestDb.js --dry-run
//   node scripts/cleanupTestDb.js
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { loadProductMaster } from '../src/data/products.js';

const dry = process.argv.includes('--dry-run');
await mongoose.connect(env.mongoUri, { dbName: 'test', serverSelectionTimeoutMS: 10000 });
const db = mongoose.connection.db;

const userFilter = { email: /@packcheck\.test$/ };
const productFilter = { $or: loadProductMaster().map((p) => ({ code: p.code, name: p.name })) };

const users = await db.collection('users').find(userFilter, { projection: { email: 1 } }).toArray();
const products = await db.collection('products').find(productFilter, { projection: { code: 1, name: 1 } }).toArray();

console.log(`In database "test":`);
console.log(`  ${users.length} user(s) from our seed: ${users.map((u) => u.email).join(', ') || 'none'}`);
console.log(`  ${products.length} product(s) from our seed: ${products.map((p) => `${p.code} ${p.name}`).join(', ') || 'none'}`);

if (dry) {
  console.log('\nDry run: nothing removed. Run again without --dry-run to remove exactly these.');
} else {
  const u = await db.collection('users').deleteMany(userFilter);
  const p = await db.collection('products').deleteMany(productFilter);
  console.log(`\nRemoved ${u.deletedCount} user(s) and ${p.deletedCount} product(s). Nothing else was changed.`);
}
await mongoose.disconnect();
