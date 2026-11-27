/**
 * Retry and backoff helpers for the Larkfield edge client.
 *
 * Pure functions: no I/O, no timers. The caller owns the sleep.
 */

/**
 * Exponential backoff with an optional jitter factor, capped at maxDelayMs.
 *
 * @param {number} attempt     zero-based attempt number
 * @param {object} [opts]
 * @param {number} [opts.baseMs=200]     delay for attempt 0
 * @param {number} [opts.maxDelayMs=30000] ceiling for the returned delay
 * @param {number} [opts.jitter=0]       0..1 random fraction added on top
 * @param {() => number} [opts.random=Math.random]
 * @returns {number} delay in milliseconds
 */
export function nextDelay(attempt, opts = {}) {
  const { baseMs = 200, maxDelayMs = 30000, jitter = 0, random = Math.random } = opts;
  if (!Number.isInteger(attempt) || attempt < 0) {
    throw new RangeError('attempt must be a non-negative integer');
  }
  const raw = baseMs * 2 ** attempt;
  const capped = Math.min(raw, maxDelayMs);
  const extra = jitter > 0 ? capped * jitter * random() : 0;
  return Math.min(Math.round(capped + extra), maxDelayMs);
}

/**
 * True when the HTTP status is worth retrying.
 */
export function isRetryable(status) {
  return status === 429 || (status >= 500 && status <= 599);
}
