// Shapes database documents into exactly what the UI needs.
// Includes the per-step timeline: who approved/rejected each step, when, and how long it waited.
import { Artwork } from '../models/Artwork.js';
import { Version } from '../models/Version.js';
import { Decision } from '../models/Decision.js';
import { STEPS, ROLES, waitingOn } from './workflow.js';

const userRef = (u) => (u ? { id: String(u._id), name: u.name, role: u.role, roleLabel: ROLES[u.role] } : null);

/** Five rows, one per approval step, for one version. */
export function stepTimeline(version, decisions, now = new Date()) {
  const mine = decisions.filter((d) => String(d.version) === String(version._id));
  return STEPS.map((role, i) => {
    const d = mine.find((x) => x.step === i + 1);
    const base = { step: i + 1, role, roleLabel: ROLES[role] };
    if (d) {
      return { ...base, state: d.decision === 'approve' ? 'approved' : 'rejected', by: d.userName, at: d.at, comment: d.comment, waitedMs: d.waitedMs };
    }
    if (version.workflow.status === 'in_review' && version.workflow.currentStep === i) {
      return { ...base, state: 'waiting', since: version.workflow.stepStartedAt, waitedMs: now - new Date(version.workflow.stepStartedAt) };
    }
    return { ...base, state: 'not_reached' };
  });
}

function versionView(v, decisions) {
  const mine = decisions.filter((d) => String(d.version) === String(v._id));
  const total = mine.reduce((s, d) => s + (d.waitedMs ?? 0), 0);
  return {
    id: String(v._id),
    number: v.number,
    file: { url: v.file.url, originalName: v.file.originalName, size: v.file.size, sha256: v.file.sha256 },
    uploadedBy: userRef(v.uploadedBy),
    uploadedAt: v.createdAt,
    note: v.note,
    check: {
      status: v.check.status,
      result: v.check.result,
      errors: v.check.errors,
      warnings: v.check.warnings,
      findings: v.check.findings,
      extraction: v.check.extraction,
      model: v.check.model,
      error: v.check.error,
      completedAt: v.check.completedAt,
    },
    workflow: v.workflow,
    waitingOn: waitingOn(v),
    approvedAt: v.approvedAt,
    timeline: stepTimeline(v, decisions),
    reviewTimeMs: total, // total time spent waiting on reviewers so far
  };
}

export async function artworkDetail(id) {
  const artwork = await Artwork.findById(id).populate('product').populate('createdBy', 'name role');
  if (!artwork) return null;
  const versions = await Version.find({ artwork: artwork._id }).sort({ number: -1 }).populate('uploadedBy', 'name role');
  const decisions = await Decision.find({ artwork: artwork._id }).sort({ at: 1 }).lean();

  return {
    id: String(artwork._id),
    code: artwork.code,
    title: artwork.title,
    status: artwork.status,
    product: artwork.product ? { code: artwork.product.code, name: artwork.product.name, netQuantity: artwork.product.netQuantity, mrp: artwork.product.mrp } : null,
    createdBy: userRef(artwork.createdBy),
    createdAt: artwork.createdAt,
    currentVersionId: artwork.currentVersion ? String(artwork.currentVersion) : null,
    readyVersionId: artwork.readyVersion ? String(artwork.readyVersion) : null,
    versions: versions.map((v) => versionView(v, decisions)),
    decisions: decisions.map((d) => ({ id: String(d._id), versionId: String(d.version), step: d.step, role: d.role, roleLabel: ROLES[d.role], by: d.userName, decision: d.decision, comment: d.comment, waitedMs: d.waitedMs, at: d.at })),
  };
}

export async function artworkList({ status, mine, user } = {}) {
  const filter = status ? { status } : {};
  const artworks = await Artwork.find(filter).sort({ updatedAt: -1 }).populate('product', 'code name').populate('currentVersion').populate('readyVersion', 'number').lean();

  const rows = artworks.map((a) => {
    const v = a.currentVersion;
    const w = v ? waitingOn(v) : null;
    return {
      id: String(a._id),
      code: a.code,
      title: a.title,
      status: a.status,
      product: a.product ? { code: a.product.code, name: a.product.name } : null,
      currentVersion: v ? { number: v.number, check: { status: v.check.status, result: v.check.result, errors: v.check.errors }, workflowStatus: v.workflow.status, step: v.workflow.currentStep + 1 } : null,
      readyVersion: a.readyVersion ? a.readyVersion.number : null,
      waitingOn: w,
      updatedAt: a.updatedAt,
    };
  });

  const filtered = mine && user ? rows.filter((r) => r.waitingOn?.role === user.role) : rows;
  const counts = {
    total: rows.length,
    in_review: rows.filter((r) => r.status === 'in_review').length,
    changes_requested: rows.filter((r) => r.status === 'changes_requested').length,
    ready_to_print: rows.filter((r) => r.status === 'ready_to_print').length,
    waiting_on_me: user ? rows.filter((r) => r.waitingOn?.role === user.role).length : 0,
  };
  return { artworks: filtered, counts };
}
