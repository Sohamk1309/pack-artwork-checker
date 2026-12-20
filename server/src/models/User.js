import mongoose from 'mongoose';
import { ROLES } from '../services/workflow.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    role: { type: String, required: true, enum: Object.keys(ROLES) },
    passwordHash: { type: String, required: true, select: false }, // never returned unless asked for
  },
  { timestamps: true },
);

userSchema.methods.toPublic = function toPublic() {
  return { id: String(this._id), name: this.name, email: this.email, role: this.role, roleLabel: ROLES[this.role] };
};

export const User = mongoose.model('User', userSchema);
