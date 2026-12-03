import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

describe('coverage badge', () => {
  it('is cached for this checkout', () => {
    const badge = new URL('../.lanternmark/badge.svg', import.meta.url);
    assert.ok(
      existsSync(badge),
      'badge not cached. Refresh it: see "Coverage badge" in docs/badges.md, then run the tests again.',
    );
  });
});
