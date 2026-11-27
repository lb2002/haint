/**
 * larkfield-retry — public entry point.
 *
 * Re-exports the retry helpers and a small config loader. The Larkfield
 * edge client lives in a separate package; this one only owns the retry math.
 */

export { nextDelay, isRetryable } from './retry.js';

export function loadConfig(env = process.env) {
  const key = env.LARKFIELD_API_KEY;
  const region = env.LARKFIELD_REGION ?? 'us-east-1';
  if (!key) throw new Error('LARKFIELD_API_KEY is not set');
  return { key, region };
}
