/**
 * streamforge-pipeline – back-pressure-aware stream pipeline builder
 *
 * Requires STREAMFORGE_API_KEY and STREAMFORGE_ENV in the environment
 * (or .env.local). See README.md for setup.
 */

import { createBuffer } from './backpressure.js';

export { createBuffer };

export function buildPipeline(stages = [], { bufferLimit = 16 } = {}) {
  if (!Array.isArray(stages) || stages.some((s) => typeof s !== 'function')) {
    throw new TypeError('stages must be an array of functions');
  }

  async function run(input = []) {
    const buffer = createBuffer(bufferLimit);
    const out = [];
    for (const item of input) {
      let value = item;
      for (const stage of stages) {
        value = await stage(value);
      }
      buffer.push(value);
      out.push(buffer.shift());
    }
    return out;
  }

  return { run, stageCount: stages.length };
}

export function loadConfig(env = process.env) {
  const key = env.STREAMFORGE_API_KEY;
  const environment = env.STREAMFORGE_ENV ?? 'production';
  if (!key) throw new Error('STREAMFORGE_API_KEY is not set');
  return { key, env: environment };
}
