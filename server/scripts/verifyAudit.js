#!/usr/bin/env node
// Verifies the audit hash chain from the command line:  npm run verify-audit
import mongoose from 'mongoose';
import { connectDb } from '../src/db.js';
import { verifyAudit } from '../src/services/audit.js';

await connectDb();
const r = await verifyAudit();
console.log(r.valid ? `✔ Audit trail intact: ${r.checkedEvents} events, ${r.checkedDecisions} decisions checked.` : '✘ Audit trail has been tampered with:');
for (const p of r.problems) console.log(`  - ${p.seq ? `#${p.seq}: ` : ''}${p.issue}`);
await mongoose.disconnect();
process.exit(r.valid ? 0 : 1);
