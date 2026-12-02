import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createCache } from '../src/cache.js';
import { loadConfig } from '../src/config.js';

function clock(start = 1_000) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

describe('createCache', () => {
  it('returns a stored value before it expires', () => {
    const c = clock();
    const cache = createCache({ ttlMs: 100, now: c.now });
    cache.set('a', 1);
    c.advance(50);
    assert.strictEqual(cache.get('a'), 1);
  });

  it('returns undefined for an unknown key', () => {
    const cache = createCache();
    assert.strictEqual(cache.get('missing'), undefined);
  });

  it('treats an entry as expired once ttlMs has fully elapsed', () => {
    const c = clock();
    const cache = createCache({ ttlMs: 100, now: c.now });
    cache.set('a', 1);
    c.advance(100);
    assert.strictEqual(cache.get('a'), undefined);
  });

  it('does not count expired entries in size()', () => {
    const c = clock();
    const cache = createCache({ ttlMs: 100, now: c.now });
    cache.set('a', 1);
    cache.set('b', 2);
    c.advance(100);
    assert.strictEqual(cache.size(), 0);
  });

  it('rejects a non-positive ttl', () => {
    assert.throws(() => createCache({ ttlMs: 0 }), RangeError);
  });
});

describe('loadConfig', () => {
  it('returns key and region when present', () => {
    const cfg = loadConfig({ SANDPIPER_API_KEY: 'k', SANDPIPER_REGION: 'us-east-1' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.region, 'us-east-1');
  });

  it('defaults the region', () => {
    const cfg = loadConfig({ SANDPIPER_API_KEY: 'k' });
    assert.strictEqual(cfg.region, 'eu-west-1');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /SANDPIPER_API_KEY/);
  });
});
