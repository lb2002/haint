/**
 * Runtime configuration for ironbark-seats.
 *
 * Reads IRONBARK_LICENSE_KEY and IRONBARK_EDITION from the environment
 * (or .env.local). The edition defaults to team.
 */

export function loadConfig(env = process.env) {
  const licenseKey = env.IRONBARK_LICENSE_KEY;
  const edition = env.IRONBARK_EDITION ?? 'team';
  if (!licenseKey) throw new Error('IRONBARK_LICENSE_KEY is not set');
  return { licenseKey, edition };
}
