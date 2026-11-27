import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSampler, quantile, loadConfig, summarise } from '../src/index.js';

describe('createSampler', () => {
  it('keeps everything while under capacity', () => {
    const s = createSampler(5);
    for (const v of [1, 2, 3]) s.add(v);
    assert.deepStrictEqual(s.sample().sort((a, b) => a - b), [1, 2, 3]);
    assert.strictEqual(s.seen, 3);
  });

  it('never exceeds capacity', () => {
    const s = createSampler(4);
    for (let i = 0; i < 100; i += 1) s.add(i);
    assert.strictEqual(s.sample().length, 4);
    assert.strictEqual(s.seen, 100);
  });

  it('throws for a non-positive capacity', () => {
    assert.throws(() => createSampler(0), TypeError);
  });
});

describe('quantile', () => {
  it('returns the median of a sorted range', () => {
    assert.strictEqual(quantile([1, 2, 3, 4, 5], 0.5), 3);
  });

  it('interpolates between points', () => {
    assert.strictEqual(quantile([0, 10], 0.5), 5);
  });

  it('throws for an out-of-range q', () => {
    assert.throws(() => quantile([1, 2], 1.5), TypeError);
  });

  it('throws for an empty input', () => {
    assert.throws(() => quantile([], 0.5), TypeError);
  });
});

describe('loadConfig', () => {
  it('returns key and project when present', () => {
    const cfg = loadConfig({ TIDEGLASS_API_KEY: 'k', TIDEGLASS_PROJECT: 'acme' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.project, 'acme');
  });

  it('defaults the project', () => {
    const cfg = loadConfig({ TIDEGLASS_API_KEY: 'k' });
    assert.strictEqual(cfg.project, 'default');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /TIDEGLASS_API_KEY/);
  });
});

describe('summarise', () => {
  it('reports count and quantiles', () => {
    const s = createSampler(10);
    for (const v of [10, 20, 30, 40, 50]) s.add(v);
    const out = summarise(s);
    assert.strictEqual(out.count, 5);
    assert.strictEqual(out.p50, 30);
  });

  it('handles an empty sampler', () => {
    const out = summarise(createSampler(3));
    assert.deepStrictEqual(out, { count: 0, p50: null, p95: null });
  });
});
