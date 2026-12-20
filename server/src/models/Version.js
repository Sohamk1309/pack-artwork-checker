import mongoose from 'mongoose';

const findingSchema = new mongoose.Schema(
  { ruleId: String, ruleTitle: String, errorType: String, severity: String, detail: String, evidence: String, location: String },
  { _id: false },
);

const versionSchema = new mongoose.Schema(
  {
    artwork: { type: mongoose.Schema.Types.ObjectId, ref: 'Artwork', required: true, index: true },
    number: { type: Number, required: true }, // v1, v2, ...
    file: {
      url: { type: String, required: true },
      storageId: String, // Cloudinary public_id (or local filename)
      originalName: String,
      mimeType: String,
      size: Number,
      sha256: String, // fingerprint of the exact file; also used to reject duplicate uploads
    },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, default: '' }, // designer's "what changed" note

    // Automated check (filled in a few seconds after upload)
    check: {
      status: { type: String, enum: ['pending', 'done', 'failed'], default: 'pending' },
      result: { type: String, enum: ['PASS', 'FAIL', null], default: null },
      errors: { type: Number, default: 0 },
      warnings: { type: Number, default: 0 },
      findings: [findingSchema],
      extraction: { type: mongoose.Schema.Types.Mixed, default: null }, // what the AI read, for transparency
      model: String,
      error: String, // why the check failed to run, if it did
      startedAt: Date,
      completedAt: Date,
    },

    // Human approval workflow (see services/workflow.js)
    workflow: {
      status: { type: String, enum: ['in_review', 'rejected', 'approved', 'superseded'], default: 'in_review' },
      currentStep: { type: Number, default: 0, min: 0, max: 4 },
      stepStartedAt: { type: Date, default: Date.now },
    },
    approvedAt: Date, // when it became ready to print
  },
  { timestamps: true },
);

versionSchema.index({ artwork: 1, number: 1 }, { unique: true });

export const Version = mongoose.model('Version', versionSchema);
