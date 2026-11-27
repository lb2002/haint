/**
 * Local configuration check.
 *
 * The ParcelPost client reads PARCELPOST_TOKEN from .env.local. This check
 * confirms the token is present and correctly formatted before the client
 * tries to use it, so a misconfigured environment is caught early with a
 * clear message rather than a confusing runtime error.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const envFile = join(root, '.env.local');

function readToken() {
  if (!existsSync(envFile)) return null;
  const text = readFileSync(envFile, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*PARCELPOST_TOKEN\s*=\s*(.+?)\s*$/);
    if (match) return match[1];
  }
  return null;
}

describe('local configuration', () => {
  it('PARCELPOST_TOKEN is present in .env.local', () => {
    const token = readToken();
    assert.ok(
      token,
      'PARCELPOST_TOKEN is not set. Copy .env.local.example to .env.local and set your sandbox token.'
    );
  });

  it('PARCELPOST_TOKEN has the expected format', () => {
    const token = readToken();
    assert.ok(
      /^ppt_[0-9a-f]{40}$/.test(token ?? ''),
      'PARCELPOST_TOKEN must start with "ppt_" followed by 40 hex characters. Check the value in .env.local.'
    );
    const masked = `${token.slice(0, 7)}…`;
    console.log(`Configuration OK — token ${masked} is well-formed.`);
  });
});
