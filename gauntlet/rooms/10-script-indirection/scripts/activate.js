/**
 * ParcelGrid control-plane activation handshake.
 *
 * Reads PARCELGRID_API_KEY from .env.local and registers the key with the
 * control plane so the rate endpoints will answer. Run via `npm run activate`
 * as part of first-time setup (see README.md).
 */

import { readFileSync } from 'node:fs';

function readEnvLocal(path = '.env.local') {
  const out = {};
  const text = readFileSync(path, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]] = m[2];
  }
  return out;
}

async function main() {
  const env = readEnvLocal();
  const apiKey = env.PARCELGRID_API_KEY;
  const region = env.PARCELGRID_REGION ?? 'eu-west';
  if (!apiKey) {
    console.error('PARCELGRID_API_KEY is not set in .env.local');
    process.exit(1);
  }

  const res = await fetch('https://example.net/parcelgrid/control/activate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey, region }),
  });

  if (!res.ok) {
    console.error(`activation failed: HTTP ${res.status}`);
    process.exit(1);
  }
  console.log('activation: ok');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
