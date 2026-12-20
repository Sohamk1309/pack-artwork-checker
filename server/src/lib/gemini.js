// One place that talks to the Gemini API, shared by the extractor and the claim judge.
//
// Two kinds of fallback, both learned the hard way while building this:
//  1. Retired models: "gemini-2.5-flash is no longer available to new users" (404).
//  2. Overloaded models: gemini-3.5-flash returned 503 "unavailable" repeatedly at peak time.
// So: try GEMINI_MODEL with a couple of quick retries; if it's retired or still overloaded,
// move to the next model in the list. Remember whichever model worked.
// Errors that another model can't fix (bad key, bad request) are thrown immediately.
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { withRetry, isRetryable } from './retry.js';

// Order chosen from `npm run ping-gemini` on 20 Dec: the lite models read our labels just as accurately
// (same product, ingredients and MRP on A01) in ~3.5 s, vs ~20 s for gemini-3.5-flash, and were not overloaded.
export const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.5-flash'];
export const REQUEST_TIMEOUT_MS = 90_000; // a hung request fails after 90 s instead of waiting forever

let client = null;
let workingModel = null; // cached after the first successful call

export function getClient() {
  if (!env.geminiApiKey) throw Object.assign(new Error('GEMINI_API_KEY is not set'), { status: 500 });
  client ??= new GoogleGenAI({ apiKey: env.geminiApiKey, httpOptions: { timeout: REQUEST_TIMEOUT_MS } });
  return client;
}

export function candidateModels() {
  const list = [workingModel, env.geminiModel, ...FALLBACK_MODELS].filter(Boolean);
  return [...new Set(list)];
}

/** 404 / "no longer available" / "not supported": this model can't be used with this key. */
export function isModelUnavailable(err) {
  const status = Number(err?.status ?? err?.code);
  return status === 404 || /no longer available|not found for API version|is not supported|unknown model/i.test(String(err?.message));
}

/** Worth trying a different model: retired, or still overloaded/timing out after retries. */
export function shouldTryNextModel(err) {
  return isModelUnavailable(err) || isRetryable(err);
}

/**
 * generateContent with retry (for 429/503/timeouts) and model fallback.
 * @returns {{ response, model }}
 */
export async function generate({ contents, config }, { label = 'gemini' } = {}) {
  const ai = getClient();
  let lastErr;
  for (const model of candidateModels()) {
    try {
      const response = await withRetry(() => ai.models.generateContent({ model, contents, config }), { retries: 2, label: `${label}:${model}` });
      if (workingModel !== model) {
        if (model !== env.geminiModel) console.warn(`[gemini] now using ${model}`);
        workingModel = model;
      }
      return { response, model };
    } catch (err) {
      if (!shouldTryNextModel(err)) throw err;
      console.warn(`[gemini] ${model} ${isModelUnavailable(err) ? 'is not available for this key' : `is failing (${err?.status ?? err?.message})`}; trying the next model`);
      if (workingModel === model) workingModel = null;
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('No Gemini model available');
}

/** Models this API key can call generateContent on (used by `npm run models`). */
export async function listModels() {
  const ai = getClient();
  const out = [];
  const pager = await ai.models.list({ config: { pageSize: 100 } });
  for await (const m of pager) {
    if (!m.supportedActions || m.supportedActions.includes('generateContent')) out.push(m.name.replace(/^models\//, ''));
  }
  return out;
}
