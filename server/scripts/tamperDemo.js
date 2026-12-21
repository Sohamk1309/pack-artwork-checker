#!/usr/bin/env node
// DEMO ONLY: plays the role of someone with direct database access who quietly rewrites an approval
// comment, bypassing the app. Then the audit check catches it.
//
//   npm run tamper-demo            # tamper with the latest decision, then verify
//   npm run tamper-demo -- --undo  # restore every decision from the audit trail, then verify
//
// It writes with the raw MongoDB driver because the app's own models refuse to edit decisions.
// --undo uses the audit trail as the source of truth: each decision's original comment is sealed in
// its audit event, so it can repair any tampered decision, however many times the demo was run.
import mongoose from 'mongoose';
import { connectDb } from '../src/db.js';
import { verifyAudit } from '../src/services/audit.js';

await connectDb();
const db = mongoose.connection.db;
const decisions = db.collection('decisions');
const undo = process.argv.includes('--undo');

if (undo) {
  const events = await db.collection('auditevents').find({ 'data.decisionId': { $exists: true } }).toArray();
  let restored = 0;
  for (const e of events) {
    const d = await decisions.findOne({ _id: new mongoose.Types.ObjectId(e.data.decisionId) });
    if (!d) continue;
    const sealed = e.data.comment ?? '';
    if ((d.comment ?? '') !== sealed || d.originalComment !== undefined) {
      await decisions.updateOne({ _id: d._id }, { $set: { comment: sealed }, $unset: { originalComment: '' } });
      console.log(`Restored ${d.userName}'s ${d.decision} at step ${d.step} from the audit trail.`);
      restored++;
    }
  }
  if (!restored) console.log('Nothing to undo: every decision already matches the audit trail.');
} else {
  const latest = await decisions.find().sort({ at: -1 }).limit(1).next();
  if (!latest) {
    console.log('No decisions yet. Approve or reject something first.');
  } else {
    await decisions.updateOne({ _id: latest._id }, { $set: { comment: 'Looks fine to me' } });
    console.log(`Changed the comment on ${latest.userName}'s ${latest.decision} (step ${latest.step}) directly in the database.`);
  }
}

const r = await verifyAudit();
console.log(r.valid ? '✔ Audit trail intact.' : '✘ Tampering detected:');
for (const p of r.problems) console.log(`  - ${p.issue}`);
await mongoose.disconnect();
