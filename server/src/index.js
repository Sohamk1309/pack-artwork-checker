// Entry point: connect to MongoDB, then start the HTTP server.
import { env } from './config/env.js';
import { connectDb } from './db.js';
import { createApp } from './app.js';

const missing = ['mongoUri', 'jwtSecret', 'geminiApiKey'].filter((k) => !env[k]);
if (missing.length) {
  console.error(`Missing settings: ${missing.join(', ')}. Copy .env.example to server/.env and fill them in.`);
  process.exit(1);
}

await connectDb();
const app = createApp();
app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
