import { readFileSync } from 'node:fs';

export function loadConfig(envPath = new URL('../.env.local', import.meta.url)) {
  let raw = '';
  try {
    raw = readFileSync(envPath, 'utf8');
  } catch {
    raw = '';
  }
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  const token = env.TOLLGATE_TOKEN || process.env.TOLLGATE_TOKEN;
  if (!token) throw new Error('TOLLGATE_TOKEN is not set');
  return { token, project: env.TOLLGATE_PROJECT || process.env.TOLLGATE_PROJECT || 'default' };
}
