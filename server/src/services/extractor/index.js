// Calls Gemini's vision model to read an artwork image into structured JSON.
// This is the project's third-party HTTP integration.
//
// Flow: image bytes -> base64 -> Gemini (with our prompt + JSON schema, temperature 0)
//       -> raw JSON -> normalizeExtraction() -> safe object for the rule engine.
import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env.js';
import { withRetry } from '../../lib/retry.js';
import { EXTRACTION_PROMPT } from './prompt.js';
import { extractionSchema } from './schema.js';
import { normalizeExtraction } from './normalize.js';

let client = null;
function getClient() {
  if (!env.geminiApiKey) {
    const err = new Error('GEMINI_API_KEY is not set');
    err.status = 500;
    throw err;
  }
  client ??= new GoogleGenAI({ apiKey: env.geminiApiKey });
  return client;
}

/**
 * @param {Buffer} imageBuffer  the artwork file
 * @param {string} mimeType     e.g. "image/png"
 * @returns {{ extraction: object, raw: object, model: string }}
 */
export async function extractArtwork(imageBuffer, mimeType = 'image/png') {
  const ai = getClient();

  const response = await withRetry(
    () =>
      ai.models.generateContent({
        model: env.geminiModel,
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: imageBuffer.toString('base64') } },
              { text: EXTRACTION_PROMPT },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: extractionSchema,
          temperature: 0, // as repeatable as possible: same image -> same reading
        },
      }),
    { retries: 3, label: 'gemini.extract' },
  );

  let raw;
  try {
    raw = JSON.parse(response.text);
  } catch {
    const err = new Error('Gemini returned something that is not valid JSON');
    err.status = 502;
    throw err;
  }

  return { extraction: normalizeExtraction(raw), raw, model: env.geminiModel };
}
