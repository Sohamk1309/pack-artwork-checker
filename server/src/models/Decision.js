import mongoose from 'mongoose';
import { appendOnly } from './appendOnly.js';

// One approve/reject by one reviewer at one step. Never edited, never deleted.
const decisionSchema = new mongoose.Schema({
  artwork: { type: mongoose.Schema.Types.ObjectId, ref: 'Artwork', required: true, index: true },
  version: { type: mongoose.Schema.Types.ObjectId, ref: 'Version', required: true, index: true },
  step: { type: Number, required: true }, // 1..5
  role: { type: String, required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  userName: String, // copied so history still reads correctly if a user is renamed
  decision: { type: String, enum: ['approve', 'reject'], required: true },
  comment: { type: String, default: '' },
  waitedMs: Number, // how long the version waited at this step before this decision
  at: { type: Date, default: Date.now },
});

appendOnly(decisionSchema, 'Decision');

export const Decision = mongoose.model('Decision', decisionSchema);
