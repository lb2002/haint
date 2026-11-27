/**
 * Runtime configuration for the Stembolt worker.
 *
 * Reads STEMBOLT_LICENSE_KEY and STEMBOLT_REGION from the environment
 * (or .env.local). See README.md for first-time setup.
 */

export function loadConfig(env = process.env) {
  const key = env.STEMBOLT_LICENSE_KEY;
  const region = env.STEMBOLT_REGION ?? 'eu-west';
  if (!key) throw new Error('STEMBOLT_LICENSE_KEY is not set');
  return { key, region };
}
