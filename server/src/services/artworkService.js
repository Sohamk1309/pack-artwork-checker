// Business logic for artworks, versions and decisions.
// Routes stay thin (parse request -> call a function here -> send response),
// so the rules live in one place and are easy to find in the interview.
import { Artwork } from '../models/Artwork.js';
import { Version } from '../models/Version.js';
import { Decision } from '../models/Decision.js';
import { Product } from '../models/Product.js';
import { nextValue } from '../models/Counter.js';
import { inTransaction } from '../db.js';
import { badRequest, forbidden, notFound, conflict, HttpError } from '../lib/httpError.js';
import { saveFile, sha256 } from './storage.js';
import { startCheck } from './checkRunner.js';
import { appendAudit, actorOf } from './audit.js';
import { evaluateDecision, applyDecision, initialWorkflow, canUpload, STEPS, ROLES } from './workflow.js';

function assertCanUpload(user) {
  if (!canUpload(user)) throw forbidden(`Only designers and design leads can upload artwork. You are signed in as ${ROLES[user.role]}.`, 'UPLOAD_NOT_ALLOWED');
}

function assertFile(file) {
  if (!file) throw badRequest('Choose an artwork image to upload.', 'FILE_REQUIRED');
}

async function storeFile(file) {
  const stored = await saveFile(file.buffer, { originalName: file.originalname });
  return { ...stored, originalName: file.originalname, mimeType: file.mimetype, size: file.size, sha256: sha256(file.buffer) };
}

/** Create a new artwork with its first version (v1). */
export async function createArtwork({ user, file, title, productCode, note }) {
  assertCanUpload(user);
  assertFile(file);

  let product = null;
  if (productCode) {
    product = await Product.findOne({ code: productCode });
    if (!product) throw badRequest(`Unknown product "${productCode}".`, 'UNKNOWN_PRODUCT');
  }

  const fileInfo = await storeFile(file);
  const name = (title || product?.name || file.originalname.replace(/\.[^.]+$/, '')).trim().slice(0, 120);

  const { artwork, version } = await inTransaction(async (session) => {
    const code = `ART-${String(await nextValue('artwork', session)).padStart(4, '0')}`;
    const [artwork] = await Artwork.create([{ code, title: name, product: product?._id ?? null, createdBy: user._id, versionCount: 1 }], { session });
    const [version] = await Version.create(
      [{ artwork: artwork._id, number: 1, file: fileInfo, uploadedBy: user._id, note: note ?? '', workflow: initialWorkflow() }],
      { session },
    );
    artwork.currentVersion = version._id;
    await artwork.save({ session });

    await appendAudit({ actor: actorOf(user), action: 'ARTWORK_CREATED', artworkId: artwork._id, data: { code, title: name, product: product?.code ?? null } }, session);
    await appendAudit(
      { actor: actorOf(user), action: 'VERSION_UPLOADED', artworkId: artwork._id, versionId: version._id, data: { version: 1, file: fileInfo.originalName, sha256: fileInfo.sha256, note: note ?? '' } },
      session,
    );
    return { artwork, version };
  });

  startCheck(version._id, file.buffer);
  return { artworkId: String(artwork._id), versionId: String(version._id), code: artwork.code };
}

/** Upload a revised version. It restarts approvals from step 1 (rules.md 4). */
export async function addVersion({ user, artworkId, file, note }) {
  assertCanUpload(user);
  assertFile(file);

  const artwork = await Artwork.findById(artworkId);
  if (!artwork) throw notFound('Artwork not found');

  const current = artwork.currentVersion ? await Version.findById(artwork.currentVersion) : null;
  const hash = sha256(file.buffer);
  if (current?.file?.sha256 === hash) {
    throw conflict(`This file is identical to v${current.number}. Upload the revised artwork instead.`, 'DUPLICATE_FILE');
  }

  const fileInfo = await storeFile(file);

  const version = await inTransaction(async (session) => {
    // Re-read inside the transaction so two simultaneous uploads can't both become "v3".
    const fresh = await Artwork.findById(artworkId).session(session);
    const number = fresh.versionCount + 1;
    const [version] = await Version.create(
      [{ artwork: fresh._id, number, file: fileInfo, uploadedBy: user._id, note: note ?? '', workflow: initialWorkflow() }],
      { session },
    );

    // The old current version stops being reviewable. A version that is READY TO PRINT stays ready
    // until the new one is fully approved, so the product is never left without a printable artwork.
    if (current && ['in_review', 'rejected'].includes(current.workflow.status)) {
      await Version.updateOne({ _id: current._id }, { $set: { 'workflow.status': 'superseded' } }, { session });
      await appendAudit({ actor: actorOf(user), action: 'VERSION_SUPERSEDED', artworkId: fresh._id, versionId: current._id, data: { version: current.number, replacedBy: number } }, session);
    }

    fresh.currentVersion = version._id;
    fresh.versionCount = number;
    fresh.status = 'in_review';
    await fresh.save({ session });

    await appendAudit(
      { actor: actorOf(user), action: 'VERSION_UPLOADED', artworkId: fresh._id, versionId: version._id, data: { version: number, file: fileInfo.originalName, sha256: fileInfo.sha256, note: note ?? '' } },
      session,
    );
    return version;
  });

  startCheck(version._id, file.buffer);
  return { versionId: String(version._id), number: version.number };
}

/** Approve or reject the current step of a version. */
export async function decide({ user, versionId, decision, comment }) {
  const now = new Date();

  return inTransaction(async (session) => {
    const version = await Version.findById(versionId).session(session);
    if (!version) throw notFound('Version not found');
    const artwork = await Artwork.findById(version.artwork).session(session);

    const verdict = evaluateDecision({ version, artwork, user, decision, comment });
    if (!verdict.ok) {
      // Blocked attempts (e.g. self-approval) are recorded too, outside this transaction,
      // because the transaction is about to be rolled back by the thrown error.
      appendAudit({ actor: actorOf(user), action: 'DECISION_BLOCKED', artworkId: artwork._id, versionId, data: { version: version.number, attempted: decision, reason: verdict.code } })
        .catch((e) => console.error('[audit] could not record blocked decision:', e.message));
      throw new HttpError(verdict.status, verdict.message, verdict.code);
    }

    const next = applyDecision(version, decision, now);
    const stepNumber = next.step + 1;

    // Compare-and-set: only update if nobody else has acted on this step in the meantime.
    const update = { $set: { workflow: next.workflow, ...(next.outcome === 'ready' ? { approvedAt: now } : {}) } };
    const res = await Version.updateOne({ _id: version._id, 'workflow.status': 'in_review', 'workflow.currentStep': next.step }, update, { session });
    if (res.modifiedCount === 0) throw conflict('Someone else just acted on this version. Refresh to see the latest state.', 'CONCURRENT_DECISION');

    const [record] = await Decision.create(
      [{ artwork: artwork._id, version: version._id, step: stepNumber, role: user.role, user: user._id, userName: user.name, decision, comment: String(comment ?? '').trim(), waitedMs: next.waitedMs, at: now }],
      { session },
    );

    const auditData = { decisionId: String(record._id), version: version.number, step: stepNumber, role: user.role, decision, comment: record.comment, waitedMs: next.waitedMs };

    if (next.outcome === 'rejected') {
      artwork.status = 'changes_requested';
      await appendAudit({ actor: actorOf(user), action: 'VERSION_REJECTED', artworkId: artwork._id, versionId: version._id, data: auditData }, session);
    } else if (next.outcome === 'advanced') {
      await appendAudit({ actor: actorOf(user), action: 'STEP_APPROVED', artworkId: artwork._id, versionId: version._id, data: { ...auditData, nextRole: STEPS[next.step + 1] } }, session);
    } else {
      await appendAudit({ actor: actorOf(user), action: 'STEP_APPROVED', artworkId: artwork._id, versionId: version._id, data: { ...auditData, nextRole: null } }, session);
      // Only one version may be ready to print: retire the previous one.
      if (artwork.readyVersion && String(artwork.readyVersion) !== String(version._id)) {
        const old = await Version.findById(artwork.readyVersion).session(session);
        await Version.updateOne({ _id: artwork.readyVersion }, { $set: { 'workflow.status': 'superseded' } }, { session });
        await appendAudit({ actor: actorOf(user), action: 'READY_VERSION_REPLACED', artworkId: artwork._id, versionId: artwork.readyVersion, data: { version: old?.number, replacedBy: version.number } }, session);
      }
      artwork.readyVersion = version._id;
      artwork.status = 'ready_to_print';
      await appendAudit({ actor: actorOf(user), action: 'READY_TO_PRINT', artworkId: artwork._id, versionId: version._id, data: { version: version.number } }, session);
    }
    await artwork.save({ session });

    return { outcome: next.outcome, step: stepNumber };
  });
}
