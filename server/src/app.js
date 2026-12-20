// Builds the Express app. Kept separate from index.js (which starts the server)
// so tests can import the app without opening a port.
import express from 'express';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'pack-artwork-checker' }));

  // Routes for artworks, versions, approvals and audit are added in stage 2.

  // Central error handler: every thrown error ends up here as clean JSON.
  // Internal details are logged on the server, never sent to the browser.
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on our side' : err.message });
  });

  return app;
}
