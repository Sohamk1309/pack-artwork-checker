// AI judgement for rule 3.1 only: does a printed claim mean the same as an approved claim?
// This is the ONE place the AI makes a judgement, because "same meaning in different words"
// can't be checked with a word list. It only runs for claims that don't already match exactly.
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { withRetry } from '../lib/retry.js';

const schema = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      claim: { type: 'STRING' },
      sameMeaning: { type: 'BOOLEAN' },
      matchedApprovedClaim: { type: 'STRING', nullable: true },
      reason: { type: 'STRING' },
    },
    required: ['claim', 'sameMeaning', 'reason'],
  },
};

export async function judgeClaims(claims, approvedClaims) {
  if (!env.geminiApiKey) throw new Error('GEMINI_API_KEY is not set');
  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });

  const prompt = `You check cosmetics label claims for a compliance team.
Approved claims for this product:
${approvedClaims.map((c) => `- ${c}`).join('\n')}

For each printed claim below, decide if it says THE SAME THING as one approved claim, just in different words.
Be strict: a claim that promises more, adds a number, a timeframe or a new benefit is NOT the same.
Printed claims:
${claims.map((c) => `- ${c}`).join('\n')}

Return one result per printed claim, with "claim" copied exactly. Keep "reason" under 15 words.`;

  const res = await withRetry(
    () =>
      ai.models.generateContent({
        model: env.geminiModel,
        contents: prompt,
        config: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0 },
      }),
    { retries: 2, label: 'gemini.judgeClaims' },
  );
  return JSON.parse(res.text);
}
