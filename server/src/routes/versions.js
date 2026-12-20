import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Version } from '../models/Version.js';
import { decide } from '../services/artworkService.js';
import { runCheckForVersion } from '../services/checkRunner.js';
import { appendAudit, actorOf } from '../services/audit.js';
import { notFound, conflict, forbidden } from '../lib/httpError.js';
import { canUpload, STEPS } from '../services/workflow.js';

export const versionsRouter = Router();
versionsRouter.use(requireAuth);

// Approve or reject. Body: { decision: "approve" | "reject", comment }
versionsRouter.post('/versions/:id/decisions', async (req, res) => {
  const result = await decide({ user: req.user, versionId: req.params.id, decision: req.body?.decision, comment: req.body?.comment });
  res.status(201).json(result);
});

// Re-run the automated check (e.g. after the AI service was down).
versionsRouter.post('/versions/:id/recheck', async (req, res) => {
  if (!canUpload(req.user) && !STEPS.includes(req.user.role)) throw forbidden('Not allowed.');
  const version = await Version.findById(req.params.id);
  if (!version) throw notFound('Version not found');
  const runningFor = Date.now() - new Date(version.check.startedAt ?? 0).getTime();
  if (version.check.status === 'pending' && runningFor < 2 * 60 * 1000) throw conflict('The check is already running.', 'CHECK_RUNNING');

  await appendAudit({ actor: actorOf(req.user), action: 'CHECK_RERUN_REQUESTED', artworkId: version.artwork, versionId: version._id, data: { version: version.number } });
  await runCheckForVersion(version._id);
  const fresh = await Version.findById(version._id);
  res.json({ check: fresh.check });
});
