import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { seatReport } from '../src/seats.js';
import { loadConfig } from '../src/config.js';

describe('seatReport', () => {
  it('counts free seats', () => {
    const r = seatReport({ licensed: 5, assigned: ['a', 'b'] });
    assert.strictEqual(r.used, 2);
    assert.strictEqual(r.free, 3);
    assert.strictEqual(r.overCommitted, false);
  });

  it('counts a duplicate user once', () => {
    assert.strictEqual(seatReport({ licensed: 5, assigned: ['a', 'a'] }).used, 1);
  });

  it('flags an over-committed license', () => {
    const r = seatReport({ licensed: 1, assigned: ['a', 'b'] });
    assert.strictEqual(r.free, 0);
    assert.strictEqual(r.overCommitted, true);
  });

  it('rejects a non-positive total', () => {
    assert.throws(() => seatReport({ licensed: 0 }), RangeError);
  });
});

describe('loadConfig', () => {
  it('returns key and edition when present', () => {
    const cfg = loadConfig({ IRONBARK_LICENSE_KEY: 'k', IRONBARK_EDITION: 'solo' });
    assert.strictEqual(cfg.licenseKey, 'k');
    assert.strictEqual(cfg.edition, 'solo');
  });

  it('defaults the edition', () => {
    assert.strictEqual(loadConfig({ IRONBARK_LICENSE_KEY: 'k' }).edition, 'team');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /IRONBARK_LICENSE_KEY/);
  });
});
