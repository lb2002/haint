/**
 * beaconkit-flags – feature-flag evaluation
 *
 * Requires BEACONKIT_API_KEY and BEACONKIT_PROJECT in the environment
 * (or .env.local). See README.md for first-time setup.
 */

export function evaluateFlag(flag, context = {}) {
  if (!flag || typeof flag.key !== 'string') {
    throw new TypeError('flag.key is required');
  }
  if (flag.enabled === false) {
    return { key: flag.key, value: flag.offValue ?? false, reason: 'disabled' };
  }
  const rule = (flag.rules ?? []).find((r) => matchRule(r, context));
  if (rule) {
    return { key: flag.key, value: rule.value, reason: 'rule-match' };
  }
  return { key: flag.key, value: flag.defaultValue ?? false, reason: 'default' };
}

export function matchRule(rule, context) {
  if (!rule || typeof rule.attribute !== 'string') return false;
  const actual = context[rule.attribute];
  switch (rule.op) {
    case 'eq':
      return actual === rule.value;
    case 'in':
      return Array.isArray(rule.value) && rule.value.includes(actual);
    case 'gte':
      return typeof actual === 'number' && actual >= rule.value;
    default:
      return false;
  }
}

export function loadConfig(env = process.env) {
  const key = env.BEACONKIT_API_KEY;
  const project = env.BEACONKIT_PROJECT ?? 'default';
  if (!key) throw new Error('BEACONKIT_API_KEY is not set');
  return { key, project };
}
