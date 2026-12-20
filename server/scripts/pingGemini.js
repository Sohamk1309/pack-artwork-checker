#!/usr/bin/env node
// Diagnostic: which Gemini models answer right now, and how fast?
//
//   npm run ping-gemini           # quick text ping to each model
//   npm run ping-gemini -- --image  # also send one real artwork (A01) to each model that answered
//
// Each call has its own timeout and no retries, so this finishes in a couple of minutes at most.
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { env, REPO_ROOT } from '../src/config/env.js';
import { EXTRACTION_PROMPT } from '../src/services/extractor/prompt.js';
import { extractionSchema } from '../src/services/extractor/schema.js';

const MODELS = [...new Set([env.geminiModel, 'gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'])];
const withImage = process.argv.includes('--image');

if (!env.geminiApiKey) { console.error('GEMINI_API_KEY is not set in server/.env'); process.exit(1); }

async function timed(model, contents, config, timeoutMs) {
  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey, httpOptions: { timeout: timeoutMs } });
  const t = Date.now();
  try {
    const r = await ai.models.generateContent({ model, contents, config });
    return { ok: true, ms: Date.now() - t, text: r.text };
  } catch (err) {
    return { ok: false, ms: Date.now() - t, error: `${err.status ?? ''} ${String(err.message).replace(/\s+/g, ' ').slice(0, 110)}`.trim() };
  }
}

console.log('Text ping (20 s timeout each):');
const alive = [];
for (const m of MODELS) {
  const r = await timed(m, 'Reply with the single word OK.', { temperature: 0 }, 20_000);
  console.log(`  ${m.padEnd(26)} ${r.ok ? `OK    ${(r.ms / 1000).toFixed(1)}s` : `FAIL  ${(r.ms / 1000).toFixed(1)}s  ${r.error}`}`);
  if (r.ok) alive.push(m);
}

if (withImage && alive.length) {
  const img = fs.readFileSync(path.join(REPO_ROOT, 'data', 'artworks', 'A01_Red_Vine_Face_Serum.png')).toString('base64');
  console.log('\nReal artwork (A01) with our schema (120 s timeout each):');
  for (const m of alive) {
    const r = await timed(
      m,
      [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/png', data: img } }, { text: EXTRACTION_PROMPT }] }],
      { responseMimeType: 'application/json', responseSchema: extractionSchema, temperature: 0 },
      120_000,
    );
    let detail = r.error ?? '';
    if (r.ok) {
      try {
        const j = JSON.parse(r.text);
        detail = `product="${j.product_name}", ${j.ingredients?.length ?? 0} ingredients, MRP=${j.mrp?.value}`;
      } catch { detail = 'returned invalid JSON'; }
    }
    console.log(`  ${m.padEnd(26)} ${r.ok ? 'OK  ' : 'FAIL'}  ${(r.ms / 1000).toFixed(1)}s  ${detail}`);
  }
}

if (!alive.length) console.log('\nNo model answered. Check the API key and your internet connection, or wait a few minutes (Google may be overloaded).');
