// Runs the automated check for one version: extract with Gemini, then run the rule engine,
// then save the findings and record the result in the audit trail.
//
// It runs in the background after upload (Gemini takes ~10–20 s), so the upload request returns
// immediately and the UI polls until check.status is "done" or "failed".
import { Version } from '../models/Version.js';
import { Artwork } from '../models/Artwork.js';
import { Product } from '../models/Product.js';
import { extractArtwork } from './extractor/index.js';
import { runChecks } from './ruleEngine/index.js';
import { judgeClaims } from './claimJudge.js';
import { matchProduct } from './productMatcher.js';
import { readFile } from './storage.js';
import { appendAudit, SYSTEM_ACTOR } from './audit.js';

export async function runCheckForVersion(versionId, buffer = null) {
  const version = await Version.findById(versionId);
  if (!version) return;
  const artwork = await Artwork.findById(version.artwork);

  await Version.updateOne({ _id: versionId }, { $set: { 'check.status': 'pending', 'check.error': null, 'check.startedAt': new Date() } });

  try {
    const bytes = buffer ?? (await readFile(version.file));
    const { extraction, model } = await extractArtwork(bytes, version.file.mimeType || 'image/png');

    // Which product is this artwork for? Chosen at upload, or detected from the name printed on it.
    let productDoc = artwork.product ? await Product.findById(artwork.product) : null;
    let detected = false;
    if (!productDoc) {
      const all = await Product.find();
      const { product } = matchProduct(extraction.productName, all.map((p) => p.toRuleProduct()));
      if (product) {
        productDoc = all.find((p) => p.code === product.code);
        await Artwork.updateOne({ _id: artwork._id, product: null }, { $set: { product: productDoc._id } });
        detected = true;
      }
    }

    const { findings, summary } = await runChecks({ extraction, product: productDoc?.toRuleProduct() ?? null, judgeClaims });

    await Version.updateOne(
      { _id: versionId },
      {
        $set: {
          'check.status': 'done',
          'check.result': summary.result,
          'check.errors': summary.errors,
          'check.warnings': summary.warnings,
          'check.findings': findings,
          'check.extraction': extraction,
          'check.model': model,
          'check.completedAt': new Date(),
        },
      },
    );

    await appendAudit({
      actor: SYSTEM_ACTOR,
      action: 'CHECK_COMPLETED',
      artworkId: artwork._id,
      versionId,
      data: {
        version: version.number,
        result: summary.result,
        errors: summary.errors,
        warnings: summary.warnings,
        errorTypes: findings.filter((f) => f.severity === 'error').map((f) => f.errorType),
        product: productDoc?.code ?? null,
        productDetected: detected,
      },
    });
  } catch (err) {
    console.error(`[check] version ${versionId} failed:`, err.message);
    const message = err.status === 429 ? 'The AI service is rate-limiting us. Try "Re-run check" in a minute.' : err.message;
    await Version.updateOne({ _id: versionId }, { $set: { 'check.status': 'failed', 'check.error': message, 'check.completedAt': new Date() } });
    await appendAudit({ actor: SYSTEM_ACTOR, action: 'CHECK_FAILED', artworkId: artwork._id, versionId, data: { version: version.number, error: message } });
  }
}

/** Fire-and-forget wrapper: never lets a background failure crash the server. */
export function startCheck(versionId, buffer) {
  setImmediate(() => runCheckForVersion(versionId, buffer).catch((e) => console.error('[check] unexpected:', e)));
}
