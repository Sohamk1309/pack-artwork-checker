import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isModelUnavailable, shouldTryNextModel } from '../src/lib/gemini.js';
import { isRetryable } from '../src/lib/retry.js';

test('a retired model is detected so we fall back to the next model', () => {
  // The exact error Google returned while building this project
  const err = Object.assign(new Error('{"error":{"code":404,"message":"This model models/gemini-2.5-flash is no longer available to new users."}}'), { status: 404 });
  assert.equal(isModelUnavailable(err), true);
  assert.equal(isRetryable(err), false); // retrying the same retired model is pointless
});

test('a bad API key is not treated as a missing model', () => {
  const err = Object.assign(new Error('API key not valid'), { status: 400 });
  assert.equal(isModelUnavailable(err), false);
});

test('an overloaded model (503 after retries) moves on to the next model', () => {
  assert.equal(shouldTryNextModel({ status: 503, message: 'The model is overloaded' }), true);
  assert.equal(shouldTryNextModel({ message: 'fetch failed' }), true);
  assert.equal(shouldTryNextModel({ status: 400, message: 'API key not valid' }), false);
});

test('rate limiting is retried on the same model', () => {
  assert.equal(isRetryable({ status: 429, message: 'Resource exhausted' }), true);
  assert.equal(isModelUnavailable({ status: 429, message: 'Resource exhausted' }), false);
});
