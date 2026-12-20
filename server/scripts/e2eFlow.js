#!/usr/bin/env node
// End-to-end test of the review workflow, exactly as the brief describes it, against a running server:
//   upload v1 -> reviewers reject with comments -> upload v2 -> approve through every step
//   -> check history, timings and permissions (can a designer approve their own artwork?)
//
//   API_URL=http://localhost:5000 SEED_PASSWORD='...' npm run e2e
//
// Uses A02 (wrong MRP) as v1 and A02_v2 (fixed) as v2.
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../src/config/env.js';

const API = (process.env.API_URL || `http://localhost:${process.env.PORT || 5050}`).replace(/\/$/, '');
const PASSWORD = process.env.SEED_PASSWORD;
if (!PASSWORD) { console.error('Set SEED_PASSWORD (same one used for npm run seed)'); process.exit(1); }

const EMAILS = {
  designer: 'designer@packcheck.test', lead: 'designlead@packcheck.test', lead2: 'designlead2@packcheck.test',
  brand: 'brand@packcheck.test', regulatory: 'regulatory@packcheck.test', quality: 'quality@packcheck.test', vendor: 'vendor@packcheck.test',
};

let passed = 0;
let failed = 0;
const ok = (cond, msg) => { if (cond) { passed++; console.log(`  ✔ ${msg}`); } else { failed++; console.log(`  ✘ ${msg}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(token, method, url, body) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  let payload = body;
  if (body && !(body instanceof FormData)) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(API + url, { method, headers, body: payload });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, ...json };
}

async function login(email) {
  const r = await call(null, 'POST', '/api/auth/login', { email, password: PASSWORD });
  if (!r.token) {
    const hint = r.status === 403 && !r.error ? ' (something else is answering on this port, e.g. macOS AirPlay on 5000; is "npm run dev" running?)' : '';
    throw new Error(`Login failed for ${email}: HTTP ${r.status} ${r.error ?? String(r.raw ?? '').slice(0, 120)}${hint}`);
  }
  return r.token;
}

function artworkForm(file, extra = {}) {
  const form = new FormData();
  const buf = fs.readFileSync(path.join(REPO_ROOT, 'data', 'artworks', file));
  form.append('file', new Blob([buf], { type: 'image/png' }), file);
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  return form;
}

async function waitForCheck(token, artworkId, versionNumber) {
  for (let i = 0; i < 60; i++) {
    const a = await call(token, 'GET', `/api/artworks/${artworkId}`);
    const v = a.versions.find((x) => x.number === versionNumber);
    if (v.check.status !== 'pending') return v;
    await sleep(2000);
  }
  throw new Error('Check did not finish in 2 minutes');
}

// Is our API up at all?
try {
  const h = await fetch(`${API}/api/health`).then((x) => x.json());
  if (h.db !== 'up') throw new Error(`API is up but the database is ${h.db}`);
} catch (err) {
  console.error(`Can't reach the API at ${API}/api/health (${err.message}). Start it with "npm run dev" in another terminal.`);
  process.exit(1);
}

const t = {};
for (const [k, email] of Object.entries(EMAILS)) t[k] = await login(email);
console.log(`Signed in as all 7 test users against ${API}\n`);

console.log('1. Designer uploads v1 (A02: MRP printed as Rs 499, master says 449)');
const created = await call(t.designer, 'POST', '/api/artworks', artworkForm('A02_Rosemary_Hair_Growth_Oil.png', { productCode: 'P2', title: 'Rosemary Hair Growth Oil label (e2e)' }));
ok(created.status === 201, `artwork created (${created.code})`);
const id = created.artworkId;
const v1 = await waitForCheck(t.designer, id, 1);
ok(v1.check.status === 'done', `automated check finished: ${v1.check.result}`);
ok(v1.check.findings.some((f) => f.errorType === 'MRP_MISMATCH' && f.ruleId === '1.3'), 'check caught MRP_MISMATCH and cited rule 1.3');

console.log('\n2. Permission checks on v1');
let r = await call(t.designer, 'POST', `/api/versions/${v1.id}/decisions`, { decision: 'approve' });
ok(r.status === 403, `designer cannot approve their own artwork (${r.code})`);
r = await call(t.brand, 'POST', `/api/versions/${v1.id}/decisions`, { decision: 'approve', comment: 'skip ahead' });
ok(r.status === 403 && r.code === 'WRONG_ROLE', 'brand manager cannot approve before the design lead');
r = await call(t.brand, 'POST', '/api/artworks', artworkForm('A01_Red_Vine_Face_Serum.png'));
ok(r.status === 403, 'brand manager cannot upload artwork');
r = await call(t.lead, 'POST', `/api/versions/${v1.id}/decisions`, { decision: 'approve' });
ok(r.status === 400 && r.code === 'OVERRIDE_COMMENT_REQUIRED', 'approving over a failed check needs a justification');

const own = await call(t.lead, 'POST', '/api/artworks', artworkForm('A08_Hyaluronic_Moisturiser.png', { productCode: 'P6', title: 'Hyaluronic Moisturiser label (e2e, uploaded by a lead)' }));
const ownArt = await call(t.lead, 'GET', `/api/artworks/${own.artworkId}`);
r = await call(t.lead, 'POST', `/api/versions/${ownArt.versions[0].id}/decisions`, { decision: 'approve', comment: 'my own work' });
ok(r.status === 403 && r.code === 'SELF_APPROVAL', 'a design lead cannot approve a version they uploaded');

console.log('\n3. Design lead approves with a reason, brand manager rejects');
r = await call(t.lead, 'POST', `/api/versions/${v1.id}/decisions`, { decision: 'approve', comment: 'Layout OK; leaving the price for brand to confirm' });
ok(r.status === 201 && r.outcome === 'advanced', 'design lead approved step 1');
r = await call(t.brand, 'POST', `/api/versions/${v1.id}/decisions`, { decision: 'reject', comment: '' });
ok(r.status === 400 && r.code === 'COMMENT_REQUIRED', 'rejection without a comment is refused');
r = await call(t.brand, 'POST', `/api/versions/${v1.id}/decisions`, { decision: 'reject', comment: 'MRP must be Rs 449, not 499' });
ok(r.status === 201 && r.outcome === 'rejected', 'brand manager rejected v1 with a comment');
let a = await call(t.designer, 'GET', `/api/artworks/${id}`);
ok(a.status === 'changes_requested', 'artwork is back with design');

console.log('\n4. Designer uploads v2 (A02_v2, price fixed)');
r = await call(t.designer, 'POST', `/api/artworks/${id}/versions`, artworkForm('A02_Rosemary_Hair_Growth_Oil.png'));
ok(r.status === 409 && r.code === 'DUPLICATE_FILE', 're-uploading the identical file is refused');
r = await call(t.designer, 'POST', `/api/artworks/${id}/versions`, artworkForm('A02_v2_Rosemary_Hair_Growth_Oil.png', { note: 'MRP corrected to Rs 449' }));
ok(r.status === 201 && r.number === 2, 'v2 uploaded');
const v2 = await waitForCheck(t.designer, id, 2);
ok(v2.check.result === 'PASS', `v2 automated check: ${v2.check.result}`);
ok(v2.workflow.currentStep === 0, 'approvals restarted at step 1');
r = await call(t.lead, 'POST', `/api/versions/${v1.id}/decisions`, { decision: 'approve', comment: 'old one' });
ok(r.status === 409, 'v1 can no longer be approved');

console.log('\n5. v2 approved through every step');
for (const [who, label] of [['lead', 'Design lead'], ['brand', 'Brand manager'], ['regulatory', 'Regulatory'], ['quality', 'Quality'], ['vendor', 'Print vendor']]) {
  r = await call(t[who], 'POST', `/api/versions/${v2.id}/decisions`, { decision: 'approve', comment: `${label} OK` });
  ok(r.status === 201, `${label} approved (${r.outcome})`);
}
r = await call(t.vendor, 'POST', `/api/versions/${v2.id}/decisions`, { decision: 'approve', comment: 'again' });
ok(r.status === 409, 'cannot approve twice');

console.log('\n6. History, timings and audit');
a = await call(t.designer, 'GET', `/api/artworks/${id}`);
ok(a.status === 'ready_to_print' && a.readyVersionId === v2.id, 'artwork is READY TO PRINT with v2');
ok(a.versions.find((v) => v.number === 1).workflow.status === 'superseded', 'v1 is marked superseded');
const tl = a.versions.find((v) => v.number === 2).timeline;
ok(tl.every((s) => s.state === 'approved' && typeof s.waitedMs === 'number'), 'v2 timeline shows all 5 approvals with time taken at each step');
ok(a.decisions.length === 7, `full decision history kept (${a.decisions.length} decisions across both versions)`);
const audit = await call(t.designer, 'GET', `/api/artworks/${id}/audit`);
ok(audit.events.some((e) => e.action === 'DECISION_BLOCKED' && e.data.reason === 'WRONG_ROLE'), 'blocked attempts are recorded in the audit trail');
const v = await call(t.designer, 'GET', '/api/audit/verify');
ok(v.valid === true, `audit hash chain verifies (${v.checkedEvents} events)`);
const csv = await fetch(`${API}/api/artworks/${id}/report.csv?version=1`, { headers: { authorization: `Bearer ${t.designer}` } }).then((x) => x.text());
ok(csv.includes('MRP_MISMATCH'), 'v1 check report exports as CSV');

console.log(`\n${passed} passed, ${failed} failed. Artwork: ${API}/artworks/${id}`);
process.exit(failed ? 1 : 0);
