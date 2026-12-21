#!/usr/bin/env node
// Loads a realistic demo: artworks at every stage of review, created through the real services
// (real uploads, real Gemini checks, real decisions, real audit trail). Nothing is faked or backdated.
//
//   npm run seed-demo
//
// Leaves A03, A05, A06, A07, A09 and A11 unused, for reviewers to upload themselves.
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { env, REPO_ROOT } from '../src/config/env.js';
import { connectDb } from '../src/db.js';
import { User } from '../src/models/User.js';
import { Version } from '../src/models/Version.js';
import { Artwork } from '../src/models/Artwork.js';
import { createArtwork, addVersion, decide } from '../src/services/artworkService.js';

const cloudinaryReady = env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret;
if (!cloudinaryReady && !process.argv.includes('--local')) {
  console.error('Cloudinary is not configured, so images would be saved on this computer only and the deployed app could not show them.');
  console.error('Add the CLOUDINARY_* values to server/.env first (or pass --local for a local-only demo).');
  process.exit(1);
}

await connectDb();
if (await Artwork.countDocuments()) {
  console.error('The database already has artworks. Run "npm run reset-demo -- --yes" first.');
  process.exit(1);
}

const u = {};
for (const [key, email] of Object.entries({
  designer: 'designer@packcheck.test', lead: 'designlead@packcheck.test', lead2: 'designlead2@packcheck.test',
  brand: 'brand@packcheck.test', regulatory: 'regulatory@packcheck.test', quality: 'quality@packcheck.test', vendor: 'vendor@packcheck.test',
})) {
  u[key] = await User.findOne({ email });
  if (!u[key]) { console.error(`Missing user ${email}. Run "npm run seed" first.`); process.exit(1); }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function file(name) {
  const buffer = fs.readFileSync(path.join(REPO_ROOT, 'data', 'artworks', name));
  return { buffer, originalname: name, mimetype: 'image/png', size: buffer.length };
}
async function waitForCheck(versionId) {
  for (let i = 0; i < 60; i++) {
    const v = await Version.findById(versionId);
    if (v.check.status !== 'pending') return v;
    await sleep(2000);
  }
  throw new Error('check did not finish');
}
async function upload(user, name, productCode, title, note) {
  const r = await createArtwork({ user, file: file(name), productCode, title, note });
  const v = await waitForCheck(r.versionId);
  console.log(`  ${r.code} ${title}: check ${v.check.result ?? v.check.status}`);
  await sleep(3000); // stay under the AI free-tier rate limit
  return { artworkId: r.artworkId, versionId: r.versionId };
}
const approve = (user, versionId, comment = '') => decide({ user, versionId, decision: 'approve', comment });
const reject = (user, versionId, comment) => decide({ user, versionId, decision: 'reject', comment });

console.log('Creating demo artworks (about 1 minute; each one is checked by the AI)…');

// 1. Hyaluronic Moisturiser: clean, approved by all five → ready to print
const hy = await upload(u.designer, 'A08_Hyaluronic_Moisturiser.png', 'P6', 'Hyaluronic Moisturiser 50 g carton', 'First print run');
await approve(u.lead, hy.versionId, 'Layout and colours match the brand guide.');
await approve(u.brand, hy.versionId, 'Claims match the approved list.');
await approve(u.regulatory, hy.versionId, 'All mandatory declarations present.');
await approve(u.quality, hy.versionId, 'Batch and date blocks are legible.');
await approve(u.vendor, hy.versionId, 'Printable on our 4-colour line. Proof matches.');

// 2. Rosemary Hair Growth Oil: v1 wrong MRP, rejected by brand; v2 fixed, now waiting on Quality
const ro = await upload(u.designer, 'A02_Rosemary_Hair_Growth_Oil.png', 'P2', 'Rosemary Hair Growth Oil 200 ml label', 'New label for the 200 ml bottle');
await approve(u.lead, ro.versionId, 'Layout is fine. Leaving the price for brand to confirm.');
await reject(u.brand, ro.versionId, 'MRP must be Rs 449, not 499. Please correct and re-upload.');
const ro2 = await addVersion({ user: u.designer, artworkId: ro.artworkId, file: file('A02_v2_Rosemary_Hair_Growth_Oil.png'), note: 'MRP corrected to Rs 449' });
await waitForCheck(ro2.versionId);
console.log('  … v2 uploaded and checked');
await sleep(3000);
await approve(u.lead, ro2.versionId, 'Price corrected, layout unchanged.');
await approve(u.brand, ro2.versionId, 'MRP now matches the master.');
await approve(u.regulatory, ro2.versionId, 'Declarations complete.');

// 3. Korean Rice Face Wash: missing manufacturer, licence, customer care → rejected at step 1
const ri = await upload(u.designer, 'A10_Korean_Rice_Face_Wash.png', 'P5', 'Korean Rice Face Wash 100 ml tube', '');
await reject(u.lead, ri.versionId, 'Back panel only has the Marketed-by block. Add the manufacturer name and address, licence number and customer care details.');

// 4. Red Vine Face Serum: clean, two approvals in, waiting on Regulatory
const rv = await upload(u.designer, 'A01_Red_Vine_Face_Serum.png', 'P1', 'Red Vine Face Serum 30 ml carton', '');
await approve(u.lead, rv.versionId, 'Approved for brand review.');
await approve(u.brand, rv.versionId, 'Good to go from brand.');

// 5. Rosemary Anti Hair Fall Shampoo: banned claims, just uploaded, waiting on the design lead
await upload(u.designer, 'A04_Rosemary_Anti_Hair_Fall_Shampoo.png', 'P7', 'Rosemary Anti Hair Fall Shampoo 200 ml bottle', 'Added two new claims on the front');

// 6. Vitamin C Day Cream: uploaded BY a design lead, so the other design lead must approve it
await upload(u.lead, 'A12_Vitamin_C_Day_Cream.png', 'P8', 'Vitamin C Day Cream 50 g jar', 'Uploaded by Leo (design lead): Lata needs to approve step 1');

console.log('\nDemo ready. Unused artworks for reviewers to try: A03, A05, A06, A07, A09, A11.');
await mongoose.disconnect();
