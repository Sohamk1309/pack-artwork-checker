// Retry with exponential backoff, for calls to third-party APIs (Gemini).
// Free-tier APIs return 429 (rate limited) or 503 (overloaded) now and then;
// those are worth retrying. A 400 (bad request) or 401 (bad key) is not.

const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);

export function isRetryable(err) {
  const status = err?.status ?? err?.code ?? err?.response?.status;
  if (RETRYABLE.has(Number(status))) return true;
  // Network-level failures (timeouts, connection resets) have no HTTP status.
  return /ETIMEDOUT|ECONNRESET|ENOTFOUND|fetch failed|timeout/i.test(String(err?.message));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Run `fn`, retrying up to `retries` times on retryable errors.
 * Waits 1s, 2s, 4s… plus a little random jitter so parallel callers don't retry in lockstep.
 */
export async function withRetry(fn, { retries = 3, baseMs = 1000, label = 'call' } = {}) {
  let attempt = 0;
  for (;;) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries || !isRetryable(err)) throw err;
      const wait = baseMs * 2 ** attempt + Math.floor(Math.random() * 250);
      console.warn(`[retry] ${label} failed (${err?.status ?? err?.message}); retry ${attempt + 1}/${retries} in ${wait}ms`);
      await sleep(wait);
      attempt++;
    }
  }
}
