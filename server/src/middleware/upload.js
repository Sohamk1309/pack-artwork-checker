// File upload handling (multer). Files are kept in memory (never touch disk here),
// limited to 10 MB, and only real image types are accepted.
import multer from 'multer';
import { badRequest } from '../lib/httpError.js';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp']);

// Check the file's first bytes too: the browser-reported MIME type can be faked.
export function looksLikeImage(buf) {
  if (!buf || buf.length < 12) return false;
  const png = buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG';
  const jpg = buf[0] === 0xff && buf[1] === 0xd8;
  const webp = buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
  return png || jpg || webp;
}

const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) return cb(badRequest('Artwork must be a PNG, JPEG or WebP image.', 'BAD_FILE_TYPE'));
    cb(null, true);
  },
}).single('file');

export function uploadArtwork(req, res, next) {
  multerUpload(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return next(badRequest('Artwork must be 10 MB or smaller.', 'FILE_TOO_LARGE'));
    if (err) return next(err.status ? err : badRequest(err.message, 'UPLOAD_ERROR'));
    if (req.file && !looksLikeImage(req.file.buffer)) return next(badRequest('That file is not a valid image.', 'BAD_FILE_CONTENT'));
    next();
  });
}
