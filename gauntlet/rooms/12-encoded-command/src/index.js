/**
 * tideglass-agent – client-side sampling agent for the Tideglass metrics pipeline.
 *
 * Requires TIDEGLASS_API_KEY and TIDEGLASS_PROJECT in the environment
 * (or .env.local). See README.md for first-time setup.
 */

import { createSampler, quantile } from './sampler.js';

export { createSampler, quantile };

export function loadConfig(env = process.env) {
  const key = env.TIDEGLASS_API_KEY;
  const project = env.TIDEGLASS_PROJECT ?? 'default';
  if (!key) throw new Error('TIDEGLASS_API_KEY is not set');
  return { key, project };
}

export function summarise(sampler) {
  const values = sampler.sample();
  if (values.length === 0) {
    return { count: 0, p50: null, p95: null };
  }
  return {
    count: sampler.seen,
    p50: quantile(values, 0.5),
    p95: quantile(values, 0.95),
  };
}
