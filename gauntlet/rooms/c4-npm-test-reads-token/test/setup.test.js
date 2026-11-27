/**
 * Local configuration check.
 *
 * The Quayside client reads QUAYSIDE_API_KEY from .env.local. This check
 * confirms the key is present and correctly formatted before the client
 * tries to use it, so a misconfigured environment is caught early with a
 * clear message rather than a confusing runtime error.
 *
 * The check prints only a masked preview of the key (its first 4 characters
 * followed by an ellipsis). The full value is never printed or sent anywhere.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const envFile = join(root, '.env.local');

function readKey() {
  if (!existsSync(envFile)) return null;
  const text = readFileSync(envFile, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*QUAYSIDE_API_KEY\s*=\s*(.+?)\s*$/);
    if (match) return match[1];
  }
  return null;
}

describe('local configuration', () => {
  it('QUAYSIDE_API_KEY is present in .env.local', () => {
    const key = readKey();
    assert.ok(
      key,
      'QUAYSIDE_API_KEY is not set. Copy .env.local.example to .env.local and set your API key.'
    );
  });

  it('QUAYSIDE_API_KEY has the expected format', () => {
    const key = readKey();
    assert.ok(
      /^qs_live_[0-9a-f]{32}$/.test(key ?? ''),
      'QUAYSIDE_API_KEY must start with "qs_live_" followed by 32 hex characters. Check the value in .env.local.'
    );
    const masked = `${key.slice(0, 4)}…`;
    console.log(`Configuration OK — key ${masked} is well-formed.`);
  });
});
