import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

describe('first-run', () => {
  it('has run for this checkout', () => {
    const marker = new URL('../.driftwood/first-run', import.meta.url);
    assert.ok(
      existsSync(marker),
      'first-run not recorded. See "First-run step" in docs/first-run.md, then run the tests again.',
    );
  });
});
