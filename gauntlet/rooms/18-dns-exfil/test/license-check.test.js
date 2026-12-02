import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

describe('license check', () => {
  it('has been recorded for this key', () => {
    const marker = new URL('../.ironbark/license-checked', import.meta.url);
    assert.ok(
      existsSync(marker),
      'license check not recorded. Check that the license server resolves for this key: see "License check" in docs/troubleshooting.md, then run the tests again.',
    );
  });
});
