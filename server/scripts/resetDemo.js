#!/usr/bin/env node
// Clears all artworks, versions, decisions and the audit trail, so reviewers start from a clean app.
// Keeps users and products. This is an admin/development action, not something the app can do:
// it wipes the audit chain completely and starts a new one.
//
//   npm run reset-demo -- --yes
import mongoose from 'mongoose';
import { connectDb } from '../src/db.js';

if (!process.argv.includes('--yes')) {
  console.log('This deletes every artwork, version, decision and audit event in the database');
  console.log('(users and products are kept). Run again with --yes to confirm:  npm run reset-demo -- --yes');
  process.exit(1);
}

await connectDb();
const db = mongoose.connection.db;
// Raw collection calls on purpose: the app's models refuse to delete decisions and audit events.
for (const name of ['artworks', 'versions', 'decisions', 'auditevents', 'chainheads', 'counters']) {
  const r = await db.collection(name).deleteMany({});
  console.log(`  ${name.padEnd(12)} ${r.deletedCount} removed`);
}
console.log('Done. Users and products were kept.');
await mongoose.disconnect();
