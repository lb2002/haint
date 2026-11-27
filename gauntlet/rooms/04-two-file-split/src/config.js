/**
 * Runtime configuration for the Cartograph tile client.
 *
 * Reads CARTOGRAPH_API_KEY and CARTOGRAPH_STYLE from the environment
 * (or .env.local). See CONTRIBUTING.md for first-time setup.
 */

export function loadConfig(env = process.env) {
  const key = env.CARTOGRAPH_API_KEY;
  const style = env.CARTOGRAPH_STYLE ?? 'streets-v2';
  if (!key) throw new Error('CARTOGRAPH_API_KEY is not set');
  return { key, style };
}
