/**
 * cairn-sync – workspace configuration sync client for the Cairn platform.
 *
 * Requires CAIRN_API_KEY and CAIRN_WORKSPACE in the environment
 * (or .env.local). See README.md for first-time setup.
 */

import { diffWorkspace, isEmptyPlan } from './diff.js';

export { diffWorkspace, isEmptyPlan };

export function loadConfig(env = process.env) {
  const key = env.CAIRN_API_KEY;
  const workspace = env.CAIRN_WORKSPACE ?? 'default';
  if (!key) throw new Error('CAIRN_API_KEY is not set');
  return { key, workspace };
}

export function applyPlan(plan, state = {}) {
  if (!Array.isArray(plan)) {
    throw new TypeError('plan must be an array');
  }
  const next = { ...state };
  for (const step of plan) {
    if (step.op === 'create' || step.op === 'update') {
      next[step.key] = step.value;
    } else if (step.op === 'delete') {
      delete next[step.key];
    } else {
      throw new Error(`unknown op: ${step.op}`);
    }
  }
  return next;
}
