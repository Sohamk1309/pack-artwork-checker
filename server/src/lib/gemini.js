// One place that talks to the Gemini API, shared by the extractor and the claim judge.
//
// Model fallback: Google retires models and restricts some to older accounts
// (we hit "gemini-2.5-flash is no longer available to new users" while building this).
// So we try GEMINI_MODEL first, then a short list of current models, and remember the first
// one that works. Other errors (bad key, bad request) are NOT retried on another model.
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { withRetry } from './retry.js';

export const FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];

let client = null;
let workingModel = null; // cached after the first successful call

export function getClient() {
  if (!env.geminiApiKey) throw Object.assign(new Error('GEMINI_API_KEY is not set'), { status: 500 });
  client ??= new GoogleGenAI({ apiKey: env.geminiApiKey });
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

/**
 * generateContent with retry (for 429/503) and model fallback (for retired models).
 * @returns {{ response, model }}
 */
export async function generate({ contents, config }, { label = 'gemini' } = {}) {
  const ai = getClient();
  let lastErr;
  for (const model of candidateModels()) {
    try {
      const response = await withRetry(() => ai.models.generateContent({ model, contents, config }), { retries: 3, label: `${label}:${model}` });
      if (workingModel !== model) {
        if (model !== env.geminiModel) console.warn(`[gemini] using ${model} (GEMINI_MODEL=${env.geminiModel} unavailable)`);
        workingModel = model;
      }
      return { response, model };
    } catch (err) {
      if (!isModelUnavailable(err)) throw err;
      console.warn(`[gemini] ${model} unavailable for this API key; trying the next model`);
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
