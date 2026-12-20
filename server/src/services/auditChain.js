// Tamper-evident audit trail: a hash chain (the same idea a blockchain uses, without the blockchain).
//
// Every audit event stores:
//   prevHash = the hash of the event before it
//   hash     = SHA-256( prevHash + the event's own content )
//
// If anyone edits or deletes an old event directly in the database, its hash no longer matches its
// content, and every later event's prevHash stops lining up. verifyChain() finds exactly where.
// Pure functions only; the database side lives in services/audit.js.
import crypto from 'node:crypto';

export const GENESIS_HASH = '0'.repeat(64);

/** JSON with keys sorted at every level, so the same content always produces the same string. */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

/** The fields that are protected by the hash. */
export function hashPayload(e) {
  return {
    seq: e.seq,
    at: new Date(e.at).toISOString(),
    actor: e.actor ?? null,
    action: e.action,
    artworkId: e.artworkId ? String(e.artworkId) : null,
    versionId: e.versionId ? String(e.versionId) : null,
    data: e.data ?? {},
  };
}

export function computeHash(prevHash, event) {
  return crypto.createHash('sha256').update(prevHash + canonicalJson(hashPayload(event))).digest('hex');
}

/**
 * Walk the chain in order and report every problem.
 * @param {Array} events sorted by seq ascending
 */
export function verifyChain(events) {
  const problems = [];
  let prev = GENESIS_HASH;
  let expectedSeq = 1;

  for (const e of events) {
    if (e.seq !== expectedSeq) {
      problems.push({ seq: e.seq, issue: `Sequence gap: expected event #${expectedSeq}, found #${e.seq} (an event was deleted).` });
    }
    if (e.prevHash !== prev) {
      problems.push({ seq: e.seq, issue: 'Link broken: prevHash does not match the previous event.' });
    }
    if (computeHash(e.prevHash, e) !== e.hash) {
      problems.push({ seq: e.seq, issue: `Content changed: event #${e.seq} (${e.action}) was edited after it was recorded.` });
    }
    prev = e.hash;
    expectedSeq = e.seq + 1;
  }
  return { valid: problems.length === 0, checked: events.length, problems, headHash: prev };
}
