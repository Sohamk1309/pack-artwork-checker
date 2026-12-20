// Where artwork files are kept.
// Production: Cloudinary (free tier). Local development without Cloudinary keys: server/uploads/.
// Render's disk is wiped on every deploy, so Cloudinary is required in production.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { withRetry } from '../lib/retry.js';

const LOCAL_DIR = path.resolve(process.cwd(), 'uploads');
const useCloudinary = () => Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);

if (useCloudinary()) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

export const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

/** Save a file. Returns { url, storageId }. */
export async function saveFile(buffer, { originalName = 'artwork.png' } = {}) {
  if (useCloudinary()) {
    const result = await withRetry(
      () =>
        new Promise((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            { folder: 'pack-artworks', resource_type: 'image' },
            (err, res) => (err ? reject(Object.assign(err, { status: err.http_code })) : resolve(res)),
          );
          stream.end(buffer);
        }),
      { retries: 2, label: 'cloudinary.upload' },
    );
    return { url: result.secure_url, storageId: result.public_id };
  }

  await fs.mkdir(LOCAL_DIR, { recursive: true });
  const ext = path.extname(originalName).toLowerCase() || '.png';
  const name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  await fs.writeFile(path.join(LOCAL_DIR, name), buffer);
  return { url: `/uploads/${name}`, storageId: name };
}

/** Read a stored file back (used when re-running a check). */
export async function readFile({ url, storageId }) {
  if (url.startsWith('/uploads/')) return fs.readFile(path.join(LOCAL_DIR, storageId));
  const res = await withRetry(async () => {
    const r = await fetch(url);
    if (!r.ok) throw Object.assign(new Error(`Download failed: ${r.status}`), { status: r.status });
    return r;
  }, { label: 'storage.download' });
  return Buffer.from(await res.arrayBuffer());
}

export { LOCAL_DIR };
