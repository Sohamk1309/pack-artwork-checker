#!/usr/bin/env node
// Prints the automated check for every version of an artwork, straight from the database.
// Useful for debugging a finding: shows what the AI read and what the rules concluded.
//
//   npm run show-check -- ART-0001
//   npm run show-check -- ART-0001 --raw    # also print the full AI reading
import mongoose from 'mongoose';
import { connectDb } from '../src/db.js';
import { Artwork } from '../src/models/Artwork.js';
import { Version } from '../src/models/Version.js';
import '../src/models/Product.js'; // registers the model used by populate('product')

const code = process.argv[2];
const raw = process.argv.includes('--raw');
if (!code) { console.error('Usage: npm run show-check -- ART-0001'); process.exit(1); }

await connectDb();
const artwork = await Artwork.findOne({ code }).populate('product', 'code name');
if (!artwork) { console.error(`No artwork ${code}`); process.exit(1); }
console.log(`${artwork.code}  ${artwork.title}  (product ${artwork.product?.code ?? 'none'}, status ${artwork.status})`);

for (const v of await Version.find({ artwork: artwork._id }).sort({ number: 1 })) {
  const c = v.check;
  console.log(`\nv${v.number}  ${v.file.originalName}  check=${c.status} ${c.result ?? ''}  model=${c.model ?? '-'}  errors=${c.errors} warnings=${c.warnings}`);
  if (c.error) console.log(`  error: ${c.error}`);
  for (const f of c.findings) console.log(`  [${f.severity}] ${f.errorType} (rule ${f.ruleId}): ${f.detail}`);
  if (raw && c.extraction) console.log(JSON.stringify(c.extraction, null, 2));
}
await mongoose.disconnect();
