// MongoDB connection (Mongoose).
import mongoose from 'mongoose';
import { env } from './config/env.js';

export async function connectDb(uri = env.mongoUri) {
  if (!uri) throw new Error('MONGODB_URI is not set');
  mongoose.set('strictQuery', true);
  // Always use our own database, even if the URI has no name in it. Without this, MongoDB silently
  // uses "test", which can be shared with other projects on the same cluster (this happened to us).
  await mongoose.connect(uri, { dbName: env.mongoDb, serverSelectionTimeoutMS: 10000 });
  console.log(`MongoDB connected (${mongoose.connection.name})`);
  return mongoose.connection;
}

/**
 * Run `fn(session)` in a MongoDB transaction, so a decision, the version update,
 * the artwork update and the audit event are saved together or not at all.
 * Atlas clusters support transactions. A plain local mongod doesn't, so we fall back to no session there.
 */
export async function inTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    if (/Transaction numbers are only allowed on a replica set|replica set/i.test(err.message)) {
      console.warn('[db] transactions not supported here; running without one');
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
