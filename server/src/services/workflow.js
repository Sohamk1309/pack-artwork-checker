// The approval workflow from rules.md section 4, as a small state machine.
// Pure functions only (no database), so every rule is unit-tested.
//
//   uploaded ──► step 1 Design lead ─► 2 Brand ─► 3 Regulatory ─► 4 Quality ─► 5 Print vendor ─► READY TO PRINT
//                    │ reject (comment required) at any step
//                    └──────────────► REJECTED (back to design; a new version restarts at step 1)

export const ROLES = {
  designer: 'Designer',
  design_lead: 'Design lead',
  brand_manager: 'Brand manager',
  regulatory: 'Regulatory',
  quality: 'Quality',
  print_vendor: 'Print vendor',
};

// Order matters: this IS the approval order.
export const STEPS = ['design_lead', 'brand_manager', 'regulatory', 'quality', 'print_vendor'];

export const UPLOAD_ROLES = ['designer', 'design_lead'];

export const MIN_COMMENT_LENGTH = 5;

/** A refusal, with an HTTP status and a stable code the frontend can react to. */
const deny = (status, code, message) => ({ ok: false, status, code, message });

export function stepLabel(index) {
  return `Step ${index + 1} of ${STEPS.length}: ${ROLES[STEPS[index]]}`;
}

/** Who the version is waiting on right now, or null. */
export function waitingOn(version) {
  if (version?.workflow?.status !== 'in_review') return null;
  const role = STEPS[version.workflow.currentStep];
  return { step: version.workflow.currentStep + 1, role, label: ROLES[role], since: version.workflow.stepStartedAt };
}

/**
 * Can `user` record `decision` on `version` right now? Every rule from rules.md section 4 lives here.
 * @returns {{ok: true} | {ok: false, status: number, code: string, message: string}}
 */
export function evaluateDecision({ version, artwork, user, decision, comment }) {
  const text = String(comment ?? '').trim();

  if (!['approve', 'reject'].includes(decision)) {
    return deny(400, 'BAD_DECISION', 'Decision must be "approve" or "reject".');
  }

  const status = version.workflow.status;
  if (status !== 'in_review') {
    const why = { rejected: 'it was rejected', approved: 'it is already approved', superseded: 'a newer version replaced it' }[status] ?? `its status is ${status}`;
    return deny(409, 'NOT_IN_REVIEW', `This version is not awaiting review because ${why}.`);
  }

  if (String(artwork.currentVersion) !== String(version._id)) {
    return deny(409, 'SUPERSEDED', 'A newer version of this artwork exists. Review that one instead.');
  }

  const expectedRole = STEPS[version.workflow.currentStep];
  if (user.role !== expectedRole) {
    const mine = STEPS.indexOf(user.role);
    const when = mine >= 0 ? ` Your role acts at step ${mine + 1}.` : ' Your role does not approve artworks.';
    return deny(403, 'WRONG_ROLE', `This version is waiting on ${ROLES[expectedRole]} (${stepLabel(version.workflow.currentStep)}).${when}`);
  }

  // rules.md 4: "The person who uploaded a version cannot approve it."
  if (decision === 'approve' && String(version.uploadedBy) === String(user._id)) {
    return deny(403, 'SELF_APPROVAL', 'You uploaded this version, so you cannot approve it. Another design lead must approve it.');
  }

  // rules.md 4: "A rejection ... with a required comment."
  if (decision === 'reject' && text.length < MIN_COMMENT_LENGTH) {
    return deny(400, 'COMMENT_REQUIRED', 'A rejection needs a comment telling design what to fix.');
  }

  if (decision === 'approve') {
    const check = version.check ?? {};
    if (check.status === 'pending') {
      return deny(409, 'CHECK_PENDING', 'The automated check is still running. Wait for its results before approving.');
    }
    // Humans make the call, but approving over automated findings must be a conscious, recorded decision.
    if ((check.status === 'failed' || check.result === 'FAIL') && text.length < MIN_COMMENT_LENGTH) {
      const what = check.status === 'failed' ? 'The automated check could not run' : `The automated check found ${check.errors} problem(s)`;
      return deny(400, 'OVERRIDE_COMMENT_REQUIRED', `${what}. To approve anyway, add a comment explaining why.`);
    }
  }

  return { ok: true };
}

/**
 * What happens to the version after an allowed decision.
 * @returns {{ outcome: 'advanced'|'ready'|'rejected', workflow: object, waitedMs: number, step: number }}
 */
export function applyDecision(version, decision, now = new Date()) {
  const step = version.workflow.currentStep;
  const waitedMs = Math.max(0, now - new Date(version.workflow.stepStartedAt));

  if (decision === 'reject') {
    return { outcome: 'rejected', step, waitedMs, workflow: { ...version.workflow, status: 'rejected', stepStartedAt: now } };
  }
  if (step === STEPS.length - 1) {
    return { outcome: 'ready', step, waitedMs, workflow: { ...version.workflow, status: 'approved', stepStartedAt: now } };
  }
  return { outcome: 'advanced', step, waitedMs, workflow: { ...version.workflow, currentStep: step + 1, stepStartedAt: now } };
}

/** Workflow state for a freshly uploaded version: a new version always restarts at step 1. */
export function initialWorkflow(now = new Date()) {
  return { status: 'in_review', currentStep: 0, stepStartedAt: now };
}

export function canUpload(user) {
  return UPLOAD_ROLES.includes(user?.role);
}

/** "3h 12m" style durations for timelines. */
export function formatDuration(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return '<1m';
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  return [d && `${d}d`, h && `${h}h`, (mm || (!d && !h)) && `${mm}m`].filter(Boolean).join(' ');
}
