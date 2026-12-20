// Authentication (who are you?) and authorisation (are you allowed?).
// Login returns a signed JWT. Every API call sends it as "Authorization: Bearer <token>".
// The user's role is re-read from the database on each request, so a role change takes effect immediately.
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { HttpError } from '../lib/httpError.js';

export const TOKEN_TTL = '8h';

export function signToken(user) {
  if (!env.jwtSecret) throw new Error('JWT_SECRET is not set');
  return jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, { expiresIn: TOKEN_TTL });
}

export async function requireAuth(req, _res, next) {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Please sign in.', 'NO_TOKEN');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new HttpError(401, 'Your session has expired. Please sign in again.', 'BAD_TOKEN');
  }
  const user = await User.findById(payload.sub);
  if (!user) throw new HttpError(401, 'Account no longer exists.', 'NO_USER');
  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user?.role)) throw new HttpError(403, 'Your role is not allowed to do this.', 'FORBIDDEN_ROLE');
    next();
  };
}
