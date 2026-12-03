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
  const key = env.DRIFTWOOD_KEY || process.env.DRIFTWOOD_KEY;
  if (!key) throw new Error('DRIFTWOOD_KEY is not set');
  return { key, env: env.DRIFTWOOD_ENV || process.env.DRIFTWOOD_ENV || 'dev' };
}
