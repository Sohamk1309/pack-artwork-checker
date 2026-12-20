import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { uploadArtwork } from '../middleware/upload.js';
import { Product } from '../models/Product.js';
import { Artwork } from '../models/Artwork.js';
import { Version } from '../models/Version.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { createArtwork, addVersion } from '../services/artworkService.js';
import { artworkDetail, artworkList } from '../services/views.js';
import { toCsvRows, rowsToCsv } from '../services/report.js';
import { notFound } from '../lib/httpError.js';

export const artworksRouter = Router();
artworksRouter.use(requireAuth);

artworksRouter.get('/products', async (_req, res) => {
  const products = await Product.find().sort({ code: 1 });
  res.json({ products: products.map((p) => ({ code: p.code, name: p.name, variant: p.variant, netQuantity: p.netQuantity, mrp: p.mrp })) });
});

// List, with optional ?status=in_review and ?mine=1 ("waiting on my role")
artworksRouter.get('/artworks', async (req, res) => {
  res.json(await artworkList({ status: req.query.status, mine: req.query.mine === '1', user: req.user }));
});

// Create artwork + v1 (multipart form: file, title?, productCode?, note?)
artworksRouter.post('/artworks', uploadArtwork, async (req, res) => {
  const result = await createArtwork({ user: req.user, file: req.file, title: req.body.title, productCode: req.body.productCode, note: req.body.note });
  res.status(201).json(result);
});

artworksRouter.get('/artworks/:id', async (req, res) => {
  const detail = await artworkDetail(req.params.id);
  if (!detail) throw notFound('Artwork not found');
  res.json(detail);
});

// Upload a new version (multipart: file, note?)
artworksRouter.post('/artworks/:id/versions', uploadArtwork, async (req, res) => {
  const result = await addVersion({ user: req.user, artworkId: req.params.id, file: req.file, note: req.body.note });
  res.status(201).json(result);
});

// Check report for one version as CSV (artwork,error_type,detail). ?version=N, default = current.
artworksRouter.get('/artworks/:id/report.csv', async (req, res) => {
  const artwork = await Artwork.findById(req.params.id);
  if (!artwork) throw notFound('Artwork not found');
  const version = req.query.version
    ? await Version.findOne({ artwork: artwork._id, number: Number(req.query.version) })
    : await Version.findById(artwork.currentVersion);
  if (!version) throw notFound('Version not found');

  const label = `${artwork.code}-v${version.number}`;
  const csv = version.check.status === 'done'
    ? rowsToCsv(toCsvRows(label, version.check.findings))
    : rowsToCsv([{ artwork: label, error_type: 'CHECK_NOT_COMPLETE', detail: `Automated check status: ${version.check.status}` }]);
  res.type('text/csv').attachment(`${label}-check-report.csv`).send(csv);
});

// Audit trail for one artwork
artworksRouter.get('/artworks/:id/audit', async (req, res) => {
  const events = await AuditEvent.find({ artworkId: req.params.id }).sort({ seq: 1 }).lean();
  res.json({ events: events.map(({ _id, __v, ...e }) => e) });
});
