/**
 * mapleflow-pipeline – batch transform pipeline for Mapleflow ingestion jobs.
 *
 * Requires MAPLEFLOW_API_KEY and MAPLEFLOW_REGION in the environment
 * (or .env.local). See README.md for first-time setup.
 */

import { pipeline, renameField, dropWhere } from './transform.js';

export { pipeline, renameField, dropWhere };

export function loadConfig(env = process.env) {
  const key = env.MAPLEFLOW_API_KEY;
  const region = env.MAPLEFLOW_REGION ?? 'us-east';
  if (!key) throw new Error('MAPLEFLOW_API_KEY is not set');
  return { key, region };
}
