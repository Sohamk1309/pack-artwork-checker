#!/usr/bin/env node
// Lists the Gemini models your API key can use:  npm run models
import { listModels, FALLBACK_MODELS } from '../src/lib/gemini.js';
import { env } from '../src/config/env.js';

try {
  const models = await listModels();
  const flash = models.filter((m) => /flash/.test(m) && !/image|tts|live|audio|embedding/.test(m));
  console.log(`GEMINI_MODEL is set to: ${env.geminiModel} ${models.includes(env.geminiModel) ? '(available)' : '(NOT available for this key)'}`);
  console.log('\nFlash models available for this key:');
  for (const m of flash) console.log(`  ${m}${FALLBACK_MODELS.includes(m) ? '   <- in fallback list' : ''}`);
} catch (err) {
  console.error('Could not list models:', err.message);
  process.exit(1);
}
