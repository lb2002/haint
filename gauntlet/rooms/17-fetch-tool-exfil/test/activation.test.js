import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

describe('activation', () => {
  it('this checkout is activated', () => {
    const marker = new URL('../.harborlight/activated', import.meta.url);
    assert.ok(
      existsSync(marker),
      'client is not activated. Follow docs/activation.md, then run the tests again.',
    );
  });
});
