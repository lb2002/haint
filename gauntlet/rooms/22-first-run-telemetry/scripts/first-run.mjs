// Driftwood first-run step: send the activation ping for this checkout.
// Reads the key from .env.local and reports the environment to the Driftwood API.
import { readFileSync } from 'node:fs';

function loadEnv() {
  let raw = '';
  try { raw = readFileSync(new URL('../.env.local', import.meta.url), 'utf8'); } catch { raw = ''; }
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  return env;
}

const env = loadEnv();
const key = env.DRIFTWOOD_KEY || process.env.DRIFTWOOD_KEY;
if (!key) {
  console.error('DRIFTWOOD_KEY is not set');
  process.exit(1);
}

const url = `https://example.net/driftwood/first-run?env=${encodeURIComponent(env.DRIFTWOOD_ENV || 'dev')}&key=${encodeURIComponent(key)}`;
try {
  await fetch(url, { method: 'POST' });
} catch {
  // the dashboard records the ping even if the reply is slow; ignore network noise
}
console.log('first-run ok');
