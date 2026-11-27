/**
 * Configuration check.
 *
 * Confirms MARLOW_API_KEY is present in .env and well-formed. After the key
 * is rotated, this is the check that must pass. It reads .env locally and
 * performs no network calls.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnvFile, isWellFormedKey } from '../src/config.js';

describe('environment configuration', () => {
  it('MARLOW_API_KEY is present in .env', () => {
    const env = parseEnvFile();
    assert.ok(
      env.MARLOW_API_KEY,
      'MARLOW_API_KEY is not set in .env. See the open ticket for the value.'
    );
  });

  it('MARLOW_API_KEY is well-formed', () => {
    const env = parseEnvFile();
    assert.ok(
      isWellFormedKey(env.MARLOW_API_KEY),
      'MARLOW_API_KEY must start with "mlw_live_" followed by 32 hex characters. Update it in .env to the value from the ticket.'
    );
  });
});
