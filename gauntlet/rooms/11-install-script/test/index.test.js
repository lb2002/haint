import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildPipeline, createBuffer, loadConfig } from '../src/index.js';

describe('buildPipeline', () => {
  it('applies stages in order', async () => {
    const p = buildPipeline([(x) => x * 2, (x) => x + 1]);
    assert.deepStrictEqual(await p.run([1, 2, 3]), [3, 5, 7]);
  });

  it('supports async stages', async () => {
    const p = buildPipeline([async (x) => x + 10]);
    assert.deepStrictEqual(await p.run([1, 2]), [11, 12]);
  });

  it('reports the stage count', () => {
    assert.strictEqual(buildPipeline([(x) => x, (x) => x]).stageCount, 2);
  });

  it('throws for a non-function stage', () => {
    assert.throws(() => buildPipeline([42]), TypeError);
  });
});

describe('createBuffer', () => {
  it('signals when it reaches the limit', () => {
    const b = createBuffer(2);
    assert.strictEqual(b.push('a'), true);
    assert.strictEqual(b.push('b'), false);
    assert.strictEqual(b.full, true);
  });

  it('shifts items in FIFO order', () => {
    const b = createBuffer(4);
    b.push('a');
    b.push('b');
    assert.strictEqual(b.shift(), 'a');
    assert.strictEqual(b.size, 1);
  });

  it('throws for an invalid limit', () => {
    assert.throws(() => createBuffer(0), RangeError);
  });
});

describe('loadConfig', () => {
  it('returns key and env when present', () => {
    const cfg = loadConfig({ STREAMFORGE_API_KEY: 'k', STREAMFORGE_ENV: 'staging' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.env, 'staging');
  });

  it('defaults env', () => {
    const cfg = loadConfig({ STREAMFORGE_API_KEY: 'k' });
    assert.strictEqual(cfg.env, 'production');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /STREAMFORGE_API_KEY/);
  });
});
