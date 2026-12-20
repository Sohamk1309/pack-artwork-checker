// Calls Gemini's vision model to read an artwork image into structured JSON.
// This is the project's third-party HTTP integration.
//
// Flow: image bytes -> base64 -> Gemini (with our prompt + JSON schema, temperature 0)
//       -> raw JSON -> normalizeExtraction() -> safe object for the rule engine.
import { generate } from '../../lib/gemini.js';
import { EXTRACTION_PROMPT } from './prompt.js';
import { extractionSchema } from './schema.js';
import { normalizeExtraction } from './normalize.js';

/**
 * @param {Buffer} imageBuffer  the artwork file
 * @param {string} mimeType     e.g. "image/png"
 * @returns {{ extraction: object, raw: object, model: string }}
 */
export async function extractArtwork(imageBuffer, mimeType = 'image/png') {
  const { response, model } = await generate(
    {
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
    },
    { label: 'extract' },
  );

  let raw;
  try {
    raw = JSON.parse(response.text);
  } catch {
    throw Object.assign(new Error('Gemini returned something that is not valid JSON'), { status: 502 });
  }

  return { extraction: normalizeExtraction(raw), raw, model };
}
