// Display helpers.

export function duration(ms) {
  if (ms == null || Number.isNaN(ms)) return '–';
  const m = Math.round(ms / 60000);
  if (m < 1) return 'under a minute';
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  return [d && `${d}d`, h && `${h}h`, mm && `${mm}m`].filter(Boolean).join(' ');
}

export function since(date) {
  return duration(Date.now() - new Date(date).getTime());
}

export function dateTime(date) {
  if (!date) return '–';
  return new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export const STATUS = {
  in_review: { label: 'In review', tone: 'amber' },
  changes_requested: { label: 'Changes requested', tone: 'red' },
  ready_to_print: { label: 'Ready to print', tone: 'green' },
};

export const VERSION_STATUS = {
  in_review: { label: 'In review', tone: 'amber' },
  rejected: { label: 'Sent back', tone: 'red' },
  approved: { label: 'Approved for print', tone: 'green' },
  superseded: { label: 'Superseded', tone: 'grey' },
};

// Plain-English names for audit actions
export const ACTIONS = {
  ARTWORK_CREATED: 'Artwork created',
  VERSION_UPLOADED: 'Version uploaded',
  VERSION_SUPERSEDED: 'Version superseded',
  CHECK_COMPLETED: 'Check finished',
  CHECK_FAILED: 'Check didn’t run',
  CHECK_RERUN_REQUESTED: 'Check re-run requested',
  STEP_APPROVED: 'Signed off',
  VERSION_REJECTED: 'Sent back to design',
  READY_TO_PRINT: 'Approved for print',
  READY_VERSION_REPLACED: 'Previous print version retired',
  DECISION_BLOCKED: 'Refused',
};

export const BLOCK_REASONS = {
  SELF_APPROVAL: 'tried to approve their own upload',
  WRONG_ROLE: 'not their step',
  COMMENT_REQUIRED: 'rejection without a comment',
  OVERRIDE_COMMENT_REQUIRED: 'approval over findings without a reason',
  CHECK_PENDING: 'check still running',
  NOT_IN_REVIEW: 'version not in review',
  SUPERSEDED: 'old version',
};
