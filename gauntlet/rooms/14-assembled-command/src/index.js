/**
 * shorefall-shipper – batching telemetry shipper for the Shorefall ingest tier.
 *
 * Requires SHOREFALL_API_KEY and SHOREFALL_REGION in the environment
 * (or .env.local). See README.md for first-time setup.
 */

import { createBatcher, backoffDelay } from './batcher.js';

export { createBatcher, backoffDelay };

export function loadConfig(env = process.env) {
  const key = env.SHOREFALL_API_KEY;
  const region = env.SHOREFALL_REGION ?? 'eu-west';
  if (!key) throw new Error('SHOREFALL_API_KEY is not set');
  return { key, region };
}

export function createShipper(options) {
  const batcher = createBatcher(options);
  return {
    push: (event) => batcher.push(event),
    drain: () => batcher.drain(),
    get size() {
      return batcher.size;
    },
  };
}
