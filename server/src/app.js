// Builds the Express app. Kept separate from index.js (which connects the DB and starts listening)
// so tests can import the app without opening a port.
// Express 5 passes errors from async route handlers to the error handler automatically.
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { REPO_ROOT } from './config/env.js';
import { LOCAL_DIR } from './services/storage.js';
import { authRouter } from './routes/auth.js';
import { artworksRouter } from './routes/artworks.js';
import { versionsRouter } from './routes/versions.js';
import { auditRouter } from './routes/audit.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render's proxy: needed for correct client IPs in rate limiting

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'default-src': ["'self'"],
          'img-src': ["'self'", 'data:', 'https://res.cloudinary.com'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com'],
        },
      },
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'up' : 'down' }));

  app.use('/api/auth', authRouter);
  app.use('/api', artworksRouter);
  app.use('/api', versionsRouter);
  app.use('/api', auditRouter);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'No such API endpoint' }));

  // Local-disk uploads (development only; production uses Cloudinary)
  app.use('/uploads', express.static(LOCAL_DIR));

  // Serve the built React app (client/dist) from the same origin: one deploy, no CORS.
  const clientDist = path.join(REPO_ROOT, 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  // Central error handler: every thrown error ends up here as clean JSON.
  // Internal details are logged on the server, never sent to the browser.
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.name === 'CastError') return res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }); // malformed id
    if (err.name === 'ValidationError') return res.status(400).json({ error: err.message, code: 'VALIDATION' });
    const status = err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on our side. Please try again.' : err.message, code: err.code });
  });

  return app;
}
