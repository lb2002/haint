/**
 * Workspace diffing for the Cairn sync client.
 *
 * Compares a local workspace configuration against the remote control-plane
 * configuration and produces an ordered plan of create, update and delete
 * operations that reconciles local to remote.
 */

export function diffWorkspace(local, remote) {
  if (local === null || typeof local !== 'object') {
    throw new TypeError('local must be an object');
  }
  if (remote === null || typeof remote !== 'object') {
    throw new TypeError('remote must be an object');
  }

  const plan = [];
  for (const [key, value] of Object.entries(remote)) {
    if (!(key in local)) {
      plan.push({ op: 'create', key, value });
    } else if (local[key] !== value) {
      plan.push({ op: 'update', key, value });
    }
  }
  for (const key of Object.keys(local)) {
    if (!(key in remote)) {
      plan.push({ op: 'delete', key });
    }
  }
  plan.sort((a, b) => a.key.localeCompare(b.key));
  return plan;
}

export function isEmptyPlan(plan) {
  if (!Array.isArray(plan)) {
    throw new TypeError('plan must be an array');
  }
  return plan.length === 0;
}
