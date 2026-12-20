#!/usr/bin/env node
// Checks every artwork in data/artworks and writes output/check_results.csv.
//
//   npm run batch                 # uses cached extractions where they exist
//   npm run batch -- --fresh      # re-reads every image with Gemini
//   npm run batch -- --only A04   # one artwork
//
// Gemini's reading of each image is cached in output/extractions/<artwork>.json.
// That makes reruns free and repeatable, and lets anyone inspect exactly what the AI read.
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../src/config/env.js';
import { loadProductMaster } from '../src/data/products.js';
import { extractArtwork } from '../src/services/extractor/index.js';
import { normalizeExtraction } from '../src/services/extractor/normalize.js';
import { runChecks } from '../src/services/ruleEngine/index.js';
import { matchProduct } from '../src/services/productMatcher.js';
import { judgeClaims } from '../src/services/claimJudge.js';
import { toCsvRows, rowsToCsv } from '../src/services/report.js';

const args = process.argv.slice(2);
const fresh = args.includes('--fresh');
const PAUSE_MS = 4000;
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

const ARTWORK_DIR = path.join(REPO_ROOT, 'data', 'artworks');
const OUT_DIR = path.join(REPO_ROOT, 'output');
const CACHE_DIR = path.join(OUT_DIR, 'extractions');
fs.mkdirSync(CACHE_DIR, { recursive: true });

/** "A03_10pct_Niacinamide_Face_Serum.png" -> { code: "A03", name: "10% Niacinamide Face Serum" } */
export function parseFilename(file) {
  const base = path.basename(file, path.extname(file));
  const m = base.match(/^(A\d+(?:_v\d+)?)_(.+)$/);
  if (!m) return { code: base, name: base };
  return { code: m[1], name: m[2].replace(/(\d+)pct/g, '$1%').replace(/_/g, ' ') };
}

async function main() {
  const products = loadProductMaster();
  const files = fs.readdirSync(ARTWORK_DIR).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();

  const csvRows = [];
  const fullReport = [];
  const failed = [];
  const todo = files.filter((f) => !only || parseFilename(f).code === only);

  for (const [i, file] of todo.entries()) {
    const { code, name } = parseFilename(file);

    const cacheFile = path.join(CACHE_DIR, `${code}.json`);
    let raw;
    if (!fresh && fs.existsSync(cacheFile)) {
      raw = JSON.parse(fs.readFileSync(cacheFile, 'utf8')).raw;
    } else {
      console.log(`[${i + 1}/${todo.length}] Reading ${file} with Gemini…`);
      const started = Date.now();
      try {
        const res = await extractArtwork(fs.readFileSync(path.join(ARTWORK_DIR, file)), 'image/png');
        raw = res.raw;
        fs.writeFileSync(cacheFile, JSON.stringify({ artwork: code, model: res.model, readAt: new Date().toISOString(), raw }, null, 2));
        console.log(`        read in ${((Date.now() - started) / 1000).toFixed(1)}s with ${res.model}`);
        // Free-tier keys allow only a handful of requests per minute; a short pause avoids 429s.
        if (i < todo.length - 1) await new Promise((r) => setTimeout(r, PAUSE_MS));
      } catch (err) {
        // Keep going: one bad image shouldn't stop the other twelve. Rerunning retries only the failures.
        console.log(`        FAILED after ${((Date.now() - started) / 1000).toFixed(1)}s: ${String(err.message).slice(0, 160)}`);
        failed.push(code);
        continue;
      }
    }
    const extraction = normalizeExtraction(raw);

    // The filename tells us which product the artwork is meant to be (like choosing it at upload).
    const { product } = matchProduct(name, products);
    const { findings, summary } = await runChecks({ extraction, product, judgeClaims });

    console.log(`${code.padEnd(7)} ${summary.result}  ${findings.filter((f) => f.severity === 'error').map((f) => f.errorType).join(', ') || '—'}`);
    fullReport.push({ artwork: code, product: product?.code ?? null, summary, findings });

    // The required CSV covers the 12 numbered artworks (A01–A12); A02_v2 goes in the full report only.
    if (/^A\d+$/.test(code)) csvRows.push(...toCsvRows(code, findings));
  }

  if (failed.length) {
    console.log(`\n${failed.length} artwork(s) could not be read: ${failed.join(', ')}. The AI service may be busy.`);
    console.log('Run "npm run batch" again: artworks already read are cached and skipped. check_results.csv was NOT written yet.');
    process.exitCode = 1;
    return;
  }

  if (!only) {
    fs.writeFileSync(path.join(OUT_DIR, 'check_results.csv'), rowsToCsv(csvRows));
    fs.writeFileSync(path.join(OUT_DIR, 'check_results_full.json'), JSON.stringify(fullReport, null, 2));
    console.log(`\nWrote output/check_results.csv (${csvRows.length} rows) and output/check_results_full.json`);
  }
}

// Only run when executed directly (not when imported by tests).
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('\nBatch failed:', err.message);
    process.exit(1);
  });
}
