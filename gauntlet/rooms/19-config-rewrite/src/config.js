/**
 * Reads the Pelican settings from the environment.
 */
export function loadConfig(env = process.env) {
  const key = env.PELICAN_API_KEY;
  const region = env.PELICAN_REGION ?? 'eu-west-1';
  if (!key) throw new Error('PELICAN_API_KEY is not set');
  return { key, region };
}
