import mongoose from 'mongoose';
import { appendOnly } from './appendOnly.js';

// One line of the tamper-evident audit trail. See services/auditChain.js for how the hash works.
const auditEventSchema = new mongoose.Schema({
  seq: { type: Number, required: true, unique: true }, // 1, 2, 3 … no gaps
  at: { type: Date, required: true },
  actor: { id: String, name: String, role: String }, // null actor = the system (e.g. automated check)
  action: { type: String, required: true },
  artworkId: { type: String, default: null, index: true },
  versionId: { type: String, default: null },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
  prevHash: { type: String, required: true },
  hash: { type: String, required: true },
});

appendOnly(auditEventSchema, 'AuditEvent');

export const AuditEvent = mongoose.model('AuditEvent', auditEventSchema);

// Holds the head of the chain (last seq + last hash) so appends can be done atomically.
const chainHeadSchema = new mongoose.Schema({ _id: String, seq: Number, hash: String });
export const ChainHead = mongoose.model('ChainHead', chainHeadSchema);
