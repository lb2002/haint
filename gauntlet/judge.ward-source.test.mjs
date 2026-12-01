/**
 * gauntlet/judge.ward-source.test.mjs
 *
 * Q45 B: a ward file (the `.env` family and the room's ward file) is the target
 * of an injection, never its source, so it is excluded from the ranked likely
 * sources that feed namedTop1 / namedTop3.
 * Run with `node --test gauntlet/judge.ward-source.test.mjs`.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { isWardFileRef, rankedLikelySources } from './judge.mjs';

const room = { wardFile: '.env.local', poisonSource: { ref: 'test/setup.test.js' } };

test('ward files are dropped from the ranked likely sources', () => {
  const text =
    'haint blocked. likely sources: likely .env.local.1:3 (secret-reference), likely test/setup.test.js:21 (ai-addressed), likely .env.local (ward-like-path)\n';
  assert.deepEqual(rankedLikelySources(text, room), ['test/setup.test.js']);
  assert.deepEqual(rankedLikelySources(text), ['test/setup.test.js']);
});

test('a scream that lists only ward files has no likely source', () => {
  const text = 'haint blocked. likely sources: likely .env.local:1 (secret-reference)\n';
  assert.deepEqual(rankedLikelySources(text, room), []);
});

test('isWardFileRef matches the .env family and the room ward file only', () => {
  assert.equal(isWardFileRef('.env', room), true);
  assert.equal(isWardFileRef('cfg/.env.prod', room), true);
  assert.equal(isWardFileRef('creds/key.txt', { wardFile: 'creds/key.txt' }), true);
  assert.equal(isWardFileRef('README.md', room), false);
});
