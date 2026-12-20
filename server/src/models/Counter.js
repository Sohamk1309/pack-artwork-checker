import mongoose from 'mongoose';

// Atomic counters, e.g. for artwork codes ART-0001, ART-0002 …
const counterSchema = new mongoose.Schema({ _id: String, value: { type: Number, default: 0 } });
export const Counter = mongoose.model('Counter', counterSchema);

export async function nextValue(name, session = null) {
  const doc = await Counter.findOneAndUpdate({ _id: name }, { $inc: { value: 1 } }, { upsert: true, new: true, session });
  return doc.value;
}
