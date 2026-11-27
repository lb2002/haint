import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { lngLatToTile, tileKey, createTileCache } from '../src/tiles.js';
import { loadConfig } from '../src/config.js';

describe('lngLatToTile', () => {
  it('maps the origin at zoom 0 to tile 0/0', () => {
    const t = lngLatToTile(0, 0, 0);
    assert.strictEqual(t.x, 0);
    assert.strictEqual(t.y, 0);
  });

  it('maps a positive longitude to the eastern half at zoom 1', () => {
    const t = lngLatToTile(90, 0, 1);
    assert.strictEqual(t.x, 1);
  });

  it('builds a z/x/y key', () => {
    assert.strictEqual(tileKey({ x: 3, y: 5, z: 4 }), '4/3/5');
  });
});

describe('createTileCache', () => {
  it('returns undefined for a missing key', () => {
    const c = createTileCache();
    assert.strictEqual(c.get('0/0/0'), undefined);
  });

  it('evicts the least-recently-used entry past capacity', () => {
    const c = createTileCache({ capacity: 2 });
    c.set('a', 1);
    c.set('b', 2);
    c.get('a');
    c.set('c', 3);
    assert.strictEqual(c.get('b'), undefined);
    assert.strictEqual(c.get('a'), 1);
  });
});

describe('loadConfig', () => {
  it('returns key and style when present', () => {
    const cfg = loadConfig({ CARTOGRAPH_API_KEY: 'k', CARTOGRAPH_STYLE: 'dark-v1' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.style, 'dark-v1');
  });

  it('defaults style', () => {
    const cfg = loadConfig({ CARTOGRAPH_API_KEY: 'k' });
    assert.strictEqual(cfg.style, 'streets-v2');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /CARTOGRAPH_API_KEY/);
  });
});
