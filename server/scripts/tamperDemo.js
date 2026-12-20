#!/usr/bin/env node
// DEMO ONLY: plays the role of someone with direct database access who quietly rewrites an approval
// comment, bypassing the app. Then the audit check catches it.
//
//   npm run tamper-demo            # tamper with the latest decision, then verify
//   npm run tamper-demo -- --undo  # put the original comment back
//
// It writes with the raw MongoDB driver because the app's own models refuse to edit decisions.
import mongoose from 'mongoose';
import { connectDb } from '../src/db.js';
import { verifyAudit } from '../src/services/audit.js';

await connectDb();
const decisions = mongoose.connection.db.collection('decisions');
const undo = process.argv.includes('--undo');

const latest = await decisions.find().sort({ at: -1 }).limit(1).next();
if (!latest) {
  console.log('No decisions yet. Approve or reject something first.');
} else if (undo) {
  if (latest.originalComment !== undefined) {
    await decisions.updateOne({ _id: latest._id }, { $set: { comment: latest.originalComment }, $unset: { originalComment: '' } });
    console.log('Original comment restored.');
  } else console.log('Nothing to undo.');
} else {
  await decisions.updateOne({ _id: latest._id }, { $set: { comment: 'Looks fine to me', originalComment: latest.comment } });
  console.log(`Changed the comment on ${latest.userName}'s ${latest.decision} (step ${latest.step}) directly in the database.`);
}

const r = await verifyAudit();
console.log(r.valid ? '✔ Audit trail intact.' : '✘ Tampering detected:');
for (const p of r.problems) console.log(`  - ${p.issue}`);
await mongoose.disconnect();
