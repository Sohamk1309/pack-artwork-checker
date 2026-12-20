import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { User } from '../models/User.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { HttpError, badRequest } from '../lib/httpError.js';

export const authRouter = Router();

// Slow down password guessing: 20 attempts per 15 minutes per IP.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many sign-in attempts. Try again in a few minutes.' } });

authRouter.post('/login', loginLimiter, async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!email || !password) throw badRequest('Enter your email and password.');

  const user = await User.findOne({ email }).select('+passwordHash');
  // Same message whether the email or the password is wrong, so attackers can't discover valid emails.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, 'Wrong email or password.', 'BAD_LOGIN');

  res.json({ token: signToken(user), user: user.toPublic() });
});

authRouter.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

// Team directory, so reviewers can see who holds each role.
authRouter.get('/team', requireAuth, async (_req, res) => {
  const users = await User.find().sort({ role: 1, name: 1 });
  res.json({ users: users.map((u) => u.toPublic()) });
});
