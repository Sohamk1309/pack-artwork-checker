import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { verifyAudit } from '../services/audit.js';

export const auditRouter = Router();
auditRouter.use(requireAuth);

// Most recent events across all artworks
auditRouter.get('/audit', async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const events = await AuditEvent.find().sort({ seq: -1 }).limit(limit).lean();
  res.json({ events: events.map(({ _id, __v, ...e }) => e) });
});

// Recompute every hash and report whether anything was changed or deleted
auditRouter.get('/audit/verify', async (_req, res) => {
  res.json(await verifyAudit());
});
