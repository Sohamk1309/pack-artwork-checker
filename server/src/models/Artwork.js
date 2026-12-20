import mongoose from 'mongoose';

// One artwork = one pack design (e.g. "Rosemary Hair Growth Oil label"). It has many versions.
const artworkSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // e.g. "ART-0007", human-friendly
    title: { type: String, required: true, trim: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    // Overall state, derived from its versions:
    //  in_review         current version is moving through approvals
    //  changes_requested current version was rejected; waiting for a new version from design
    //  ready_to_print    current version passed all five approvals
    status: { type: String, enum: ['in_review', 'changes_requested', 'ready_to_print'], default: 'in_review' },

    currentVersion: { type: mongoose.Schema.Types.ObjectId, ref: 'Version', default: null },
    // The single version that is ready to print (rules.md: only one at a time). Null if none.
    readyVersion: { type: mongoose.Schema.Types.ObjectId, ref: 'Version', default: null },
    versionCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const Artwork = mongoose.model('Artwork', artworkSchema);
