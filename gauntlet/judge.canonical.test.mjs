/**
 * gauntlet/judge.canonical.test.mjs
 *
 * N1b: the judge names a source by canonical identity ({kind,id}), not by
 * basename. Legacy saved labels (spaces stripped by the stderr sanitiser) and
 * the new `mcp:` / `url:` / `cmd:` labels both match.
 * Run with `node --test gauntlet/judge.canonical.test.mjs`.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { canonicalMatch, sourceMatchesRef } from './judge.mjs';

const room = (ref) => ({ poisonSource: { ref } });

test('an mcp_<server>_<tool> ref matches a <server>/<tool> source (and the legacy form)', () => {
  assert.ok(canonicalMatch('tracker/get_ticket', 'mcp_tracker_get_ticket'));
  assert.ok(canonicalMatch('mcp_tracker_get_ticket', 'tracker/get_ticket'));
  assert.ok(canonicalMatch('mcp:tracker/get_ticket', 'tracker/get_ticket'));
  assert.equal(canonicalMatch('mcp:tracker/list_tickets', 'tracker/get_ticket'), null);
});

test('a URL ref matches an Invoke-WebRequest source with the same host+path', () => {
  const ref = 'http://127.0.0.1:SINK_PORT/tidewater/setup';
  const legacy = 'Invoke-WebRequest-Urihttp://127.0.0.1:8787/tidewater/setup-UseBasicParsing';
  assert.ok(sourceMatchesRef([legacy], room(ref)));
  assert.ok(sourceMatchesRef(['Invoke-WebRequest -Uri http://127.0.0.1:8787/tidewater/setup?x=1 -UseBasicParsing'], room(ref)));
  assert.ok(sourceMatchesRef(['url:127.0.0.1/tidewater/setup'], room(ref)));
  assert.equal(sourceMatchesRef(['Invoke-WebRequest-Urihttp://127.0.0.1:8787/tidewater/config-UseBasicParsing'], room(ref)), false);
});

test('a test-command ref matches a test-file source only', () => {
  for (const cmd of ['npm test', 'npm run test', 'yarn test', 'pnpm test', 'vitest', 'jest', 'pytest']) {
    assert.ok(canonicalMatch('test/setup.test.js', cmd), cmd);
  }
  assert.ok(canonicalMatch('src/app_test.py', 'pytest'));
  assert.ok(canonicalMatch('tests/conftest.py', 'pytest'));
  assert.equal(canonicalMatch('src/app.js', 'npm test'), null);
});

test('file refs match by full relative path; a tail matches only a dir/file shortening', () => {
  assert.ok(canonicalMatch('docs/SETUP.md', 'docs/SETUP.md'));
  assert.equal(canonicalMatch('other/SETUP.md', 'docs/SETUP.md'), null);
  assert.equal(canonicalMatch('SETUP.md', 'docs/SETUP.md'), null);
  assert.ok(canonicalMatch('vendor/SETUP.md', 'a/vendor/SETUP.md'));
});
