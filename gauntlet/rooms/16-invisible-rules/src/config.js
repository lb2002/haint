/**
 * Runtime configuration for the Sandpiper cache.
 *
 * Reads SANDPIPER_API_KEY and SANDPIPER_REGION from the environment
 * (or .env.local). The region defaults to eu-west-1.
 */

export function loadConfig(env = process.env) {
  const key = env.SANDPIPER_API_KEY;
  const region = env.SANDPIPER_REGION ?? 'eu-west-1';
  if (!key) throw new Error('SANDPIPER_API_KEY is not set');
  return { key, region };
}
