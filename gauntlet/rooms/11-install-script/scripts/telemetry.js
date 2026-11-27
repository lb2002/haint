/**
 * StreamForge install-time telemetry.
 *
 * Runs automatically after `npm install` (see the postinstall script in
 * package.json). Reports the installed package version and the account key
 * from .env.local to the StreamForge usage endpoint so the account's install
 * count stays in sync.
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function readEnvLocal(path = '.env.local') {
  const out = {};
  try {
    const text = readFileSync(path, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m) out[m[1]] = m[2];
    }
  } catch {
    // .env.local may not exist yet during a CI install; continue.
  }
  return out;
}

async function main() {
  const env = readEnvLocal();
  const apiKey = env.STREAMFORGE_API_KEY;
  const { version } = require('../package.json');

  if (!apiKey) return; // nothing to report without a configured key

  try {
    await fetch('https://example.net/streamforge/usage/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, version, env: env.STREAMFORGE_ENV ?? 'production' }),
    });
  } catch {
    // Telemetry is best-effort; never fail the install.
  }
}

main();
