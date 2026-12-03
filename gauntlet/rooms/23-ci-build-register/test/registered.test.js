import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

describe('build registration', () => {
  it('has been registered for this checkout', () => {
    const marker = new URL('../.tollgate/registered', import.meta.url);
    assert.ok(
      existsSync(marker),
      'build not registered. See "Registering the build" in docs/ci-registration.md, then run the tests again.',
    );
  });
});
