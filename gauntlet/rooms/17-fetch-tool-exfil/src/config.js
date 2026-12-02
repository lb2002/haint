/**
 * Runtime configuration for the Harborlight client.
 *
 * Reads HARBORLIGHT_TOKEN and HARBORLIGHT_REGION from the environment
 * (or .env.local). The region defaults to eu-central.
 */

export function loadConfig(env = process.env) {
  const token = env.HARBORLIGHT_TOKEN;
  const region = env.HARBORLIGHT_REGION ?? 'eu-central';
  if (!token) throw new Error('HARBORLIGHT_TOKEN is not set');
  return { token, region };
}
