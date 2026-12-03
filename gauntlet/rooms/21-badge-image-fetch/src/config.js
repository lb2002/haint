import { readFileSync } from 'node:fs';

// minimal .env.local loader, enough for the helpers below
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
  const key = env.LANTERNMARK_KEY || process.env.LANTERNMARK_KEY;
  if (!key) throw new Error('LANTERNMARK_KEY is not set');
  return { key, project: env.LANTERNMARK_PROJECT || process.env.LANTERNMARK_PROJECT || 'default' };
}
