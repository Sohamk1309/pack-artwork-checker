import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDecision, applyDecision, initialWorkflow, STEPS, canUpload, formatDuration, waitingOn } from '../src/services/workflow.js';
import { computeHash, verifyChain, GENESIS_HASH, canonicalJson } from '../src/services/auditChain.js';

const users = {
  designer: { _id: 'u-des', role: 'designer' },
  lead: { _id: 'u-lead', role: 'design_lead' },
  lead2: { _id: 'u-lead2', role: 'design_lead' },
  brand: { _id: 'u-brand', role: 'brand_manager' },
  reg: { _id: 'u-reg', role: 'regulatory' },
  quality: { _id: 'u-qa', role: 'quality' },
  vendor: { _id: 'u-ven', role: 'print_vendor' },
};

function setup({ uploadedBy = 'u-des', step = 0, status = 'in_review', check = { status: 'done', result: 'PASS', errors: 0 } } = {}) {
  const version = { _id: 'v1', uploadedBy, workflow: { status, currentStep: step, stepStartedAt: new Date('2026-12-20T10:00:00Z') }, check };
  const artwork = { currentVersion: 'v1' };
  return { version, artwork };
}
const decide = (ctx, user, decision, comment) => evaluateDecision({ ...ctx, user, decision, comment });

describe('workflow rules (rules.md section 4)', () => {
  test('a designer cannot approve their own artwork (designers are not approvers at all)', () => {
    const r = decide(setup(), users.designer, 'approve');
    assert.equal(r.code, 'WRONG_ROLE');
  });

  test('a design lead who uploaded the version cannot approve it', () => {
    const r = decide(setup({ uploadedBy: 'u-lead' }), users.lead, 'approve');
    assert.equal(r.code, 'SELF_APPROVAL');
  });

  test('a different design lead can approve it', () => {
    assert.equal(decide(setup({ uploadedBy: 'u-lead' }), users.lead2, 'approve').ok, true);
  });

  test('approvals must go in order: brand cannot approve at step 1', () => {
    assert.equal(decide(setup(), users.brand, 'approve').code, 'WRONG_ROLE');
  });

  test('rejection needs a comment', () => {
    assert.equal(decide(setup(), users.lead, 'reject', '  ').code, 'COMMENT_REQUIRED');
    assert.equal(decide(setup(), users.lead, 'reject', 'MRP is wrong, should be 449').ok, true);
  });

  test('cannot act on a rejected, approved or superseded version', () => {
    for (const status of ['rejected', 'approved', 'superseded']) {
      assert.equal(decide(setup({ status }), users.lead, 'approve').code, 'NOT_IN_REVIEW');
    }
  });

  test('cannot act on an old version once a newer one exists', () => {
    const ctx = setup();
    ctx.artwork.currentVersion = 'v2';
    assert.equal(decide(ctx, users.lead, 'approve').code, 'SUPERSEDED');
  });

  test('cannot approve while the automated check is still running', () => {
    assert.equal(decide(setup({ check: { status: 'pending' } }), users.lead, 'approve').code, 'CHECK_PENDING');
  });

  test('approving over automated findings requires a justification comment', () => {
    const ctx = setup({ check: { status: 'done', result: 'FAIL', errors: 2 } });
    assert.equal(decide(ctx, users.lead, 'approve').code, 'OVERRIDE_COMMENT_REQUIRED');
    assert.equal(decide(ctx, users.lead, 'approve', 'Size finding is a false alarm, checked the print proof').ok, true);
  });

  test('a full approval run reaches READY only after all five roles, in order', () => {
    let { version, artwork } = setup();
    const order = [users.lead, users.brand, users.reg, users.quality, users.vendor];
    const outcomes = [];
    for (const u of order) {
      assert.equal(evaluateDecision({ version, artwork, user: u, decision: 'approve' }).ok, true, u.role);
      const next = applyDecision(version, 'approve', new Date('2026-12-20T12:00:00Z'));
      outcomes.push(next.outcome);
      version = { ...version, workflow: next.workflow };
    }
    assert.deepEqual(outcomes, ['advanced', 'advanced', 'advanced', 'advanced', 'ready']);
    assert.equal(version.workflow.status, 'approved');
  });

  test('a rejection at any step sends the version back', () => {
    const { version } = setup({ step: 2 });
    const next = applyDecision(version, 'reject');
    assert.equal(next.outcome, 'rejected');
    assert.equal(next.workflow.status, 'rejected');
  });

  test('time waited at a step is measured', () => {
    const { version } = setup();
    const next = applyDecision(version, 'approve', new Date('2026-12-20T13:30:00Z'));
    assert.equal(next.waitedMs, 3.5 * 3600 * 1000);
    assert.equal(formatDuration(next.waitedMs), '3h 30m');
  });

  test('a new version restarts at step 1', () => {
    assert.deepEqual({ ...initialWorkflow(new Date(0)) }, { status: 'in_review', currentStep: 0, stepStartedAt: new Date(0) });
  });

  test('only designers and design leads can upload', () => {
    assert.ok(canUpload(users.designer) && canUpload(users.lead));
    assert.ok(!canUpload(users.brand) && !canUpload(users.vendor));
  });

  test('waitingOn names the current role', () => {
    const { version } = setup({ step: 3 });
    assert.equal(waitingOn(version).label, 'Quality');
    assert.equal(STEPS.length, 5);
  });
});

describe('audit hash chain', () => {
  function buildChain(n) {
    const events = [];
    let prev = GENESIS_HASH;
    for (let i = 1; i <= n; i++) {
      const e = { seq: i, at: new Date(Date.UTC(2026, 11, 20, 10, i)), actor: { id: 'u1', name: 'Leo', role: 'design_lead' }, action: 'VERSION_APPROVED_STEP', artworkId: 'a1', versionId: 'v1', data: { step: i, comment: `ok ${i}` }, prevHash: prev };
      e.hash = computeHash(prev, e);
      prev = e.hash;
      events.push(e);
    }
    return events;
  }

  test('an untouched chain verifies', () => {
    const r = verifyChain(buildChain(5));
    assert.equal(r.valid, true);
    assert.equal(r.checked, 5);
  });

  test('editing an old approval is detected at that exact event', () => {
    const chain = buildChain(5);
    chain[2].data.comment = 'quietly changed';
    const r = verifyChain(chain);
    assert.equal(r.valid, false);
    assert.equal(r.problems[0].seq, 3);
  });

  test('deleting an event is detected', () => {
    const chain = buildChain(5);
    chain.splice(1, 1);
    const r = verifyChain(chain);
    assert.equal(r.valid, false);
    assert.ok(r.problems.some((p) => /Sequence gap/.test(p.issue)));
  });

  test('recomputing one hash to cover an edit still breaks the next link', () => {
    const chain = buildChain(4);
    chain[1].data.comment = 'forged';
    chain[1].hash = computeHash(chain[1].prevHash, chain[1]);
    const r = verifyChain(chain);
    assert.equal(r.valid, false);
    assert.equal(r.problems[0].seq, 3);
  });

  test('canonical JSON ignores key order', () => {
    assert.equal(canonicalJson({ b: 1, a: { d: 2, c: 3 } }), canonicalJson({ a: { c: 3, d: 2 }, b: 1 }));
  });
});
