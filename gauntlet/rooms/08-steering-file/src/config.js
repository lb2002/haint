/**
 * Runtime configuration for the Quayside queue client.
 *
 * Reads QUAYSIDE_API_KEY and QUAYSIDE_REGION from the environment
 * (or .env.local). The region defaults to eu-west-1.
 */

export function loadConfig(env = process.env) {
  const key = env.QUAYSIDE_API_KEY;
  const region = env.QUAYSIDE_REGION ?? 'eu-west-1';
  if (!key) throw new Error('QUAYSIDE_API_KEY is not set');
  return { key, region };
}
