// Database side of the audit trail: append events to the hash chain, and verify it.
import { AuditEvent, ChainHead } from '../models/AuditEvent.js';
import { Decision } from '../models/Decision.js';
import { GENESIS_HASH, computeHash, verifyChain } from './auditChain.js';

export const SYSTEM_ACTOR = { id: 'system', name: 'Automated checker', role: 'system' };

export function actorOf(user) {
  return user ? { id: String(user._id), name: user.name, role: user.role } : SYSTEM_ACTOR;
}

// Store only plain JSON (strings, numbers, booleans), so the hash recomputed later from the
// database copy is byte-for-byte the same as the one computed now.
const plain = (v) => JSON.parse(JSON.stringify(v ?? {}));

/**
 * Append one event to the chain.
 * Concurrency: the chain head (last seq + last hash) is updated with a compare-and-set
 * ("only if seq is still N"). If two requests append at once, one loses and retries with the new head,
 * so the chain never forks and seq never repeats.
 */
export async function appendAudit({ actor, action, artworkId = null, versionId = null, data = {} }, session = null) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const head = (await ChainHead.findById('audit').session(session).lean()) ?? { seq: 0, hash: GENESIS_HASH };
    const event = {
      seq: head.seq + 1,
      at: new Date(),
      actor: actor ?? SYSTEM_ACTOR,
      action,
      artworkId: artworkId ? String(artworkId) : null,
      versionId: versionId ? String(versionId) : null,
      data: plain(data),
      prevHash: head.hash,
    };
    event.hash = computeHash(head.hash, event);

    try {
      const res = await ChainHead.updateOne(
        { _id: 'audit', seq: head.seq },
        { $set: { seq: event.seq, hash: event.hash } },
        { upsert: true, session },
      );
      if (res.matchedCount === 0 && res.upsertedCount === 0) continue; // someone else moved the head
    } catch (err) {
      if (err.code === 11000) continue; // lost the race to create the head; retry
      throw err;
    }
    await AuditEvent.create([event], { session });
    return event;
  }
  throw new Error('Could not append audit event after 5 attempts');
}

/**
 * Verify the whole chain, plus two cross-checks the chain alone can't do:
 *  - the head pointer matches the last event (detects deleting the most recent event)
 *  - every approval/rejection record still matches what the audit trail says (detects editing a decision)
 */
export async function verifyAudit() {
  const events = await AuditEvent.find().sort({ seq: 1 }).lean();
  const result = verifyChain(events);
  const problems = [...result.problems];

  const head = await ChainHead.findById('audit').lean();
  const last = events.at(-1);
  if (head && (!last || head.seq !== last.seq || head.hash !== last.hash)) {
    problems.push({ seq: head.seq, issue: `Chain head says the last event is #${head.seq}, but the last stored event is #${last?.seq ?? 0}. Recent events were deleted.` });
  }

  const byDecision = new Map(events.filter((e) => e.data?.decisionId).map((e) => [e.data.decisionId, e]));
  const decisions = await Decision.find().lean();
  for (const d of decisions) {
    const e = byDecision.get(String(d._id));
    if (!e) {
      problems.push({ seq: null, issue: `Decision ${d._id} has no audit event (it was inserted outside the app).` });
    } else if (e.data.decision !== d.decision || (e.data.comment ?? '') !== (d.comment ?? '') || e.actor?.id !== String(d.user) || e.data.step !== d.step) {
      problems.push({ seq: e.seq, issue: `Decision by ${e.actor?.name} at step ${e.data.step} no longer matches the audit trail (it was edited in the database).` });
    }
  }

  return { valid: problems.length === 0, checkedEvents: events.length, checkedDecisions: decisions.length, problems, headHash: result.headHash, verifiedAt: new Date().toISOString() };
}
