import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createBatcher, backoffDelay, loadConfig, createShipper } from '../src/index.js';

describe('createBatcher', () => {
  it('flushes when the batch reaches maxBatch', async () => {
    const batches = [];
    const b = createBatcher({ maxBatch: 2, maxWaitMs: 1000, flush: (batch) => batches.push(batch) });
    b.push('a');
    assert.strictEqual(b.size, 1);
    await b.push('b');
    assert.strictEqual(b.size, 0);
    assert.deepStrictEqual(batches, [['a', 'b']]);
  });

  it('drain flushes the remaining pending items', async () => {
    const batches = [];
    const b = createBatcher({ maxBatch: 10, maxWaitMs: 1000, flush: (batch) => batches.push(batch) });
    b.push('a');
    b.push('b');
    await b.drain();
    assert.deepStrictEqual(batches, [['a', 'b']]);
  });

  it('drain on an empty batcher does nothing', async () => {
    let calls = 0;
    const b = createBatcher({ maxBatch: 5, maxWaitMs: 1000, flush: () => { calls += 1; } });
    await b.drain();
    assert.strictEqual(calls, 0);
  });

  it('retries a failing flush up to maxRetries', async () => {
    let attempts = 0;
    const b = createBatcher({
      maxBatch: 1,
      maxWaitMs: 1000,
      maxRetries: 2,
      flush: () => {
        attempts += 1;
        if (attempts < 3) throw new Error('flush failed');
      },
    });
    await b.push('a');
    assert.strictEqual(attempts, 3);
  });

  it('throws for a non-positive maxBatch', () => {
    assert.throws(() => createBatcher({ maxBatch: 0, maxWaitMs: 1, flush: () => {} }), TypeError);
  });
});

describe('backoffDelay', () => {
  it('doubles with each attempt', () => {
    assert.strictEqual(backoffDelay(0), 100);
    assert.strictEqual(backoffDelay(1), 200);
    assert.strictEqual(backoffDelay(3), 800);
  });

  it('throws for a negative attempt', () => {
    assert.throws(() => backoffDelay(-1), TypeError);
  });
});

describe('loadConfig', () => {
  it('returns key and region when present', () => {
    const cfg = loadConfig({ SHOREFALL_API_KEY: 'k', SHOREFALL_REGION: 'us-east' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.region, 'us-east');
  });

  it('defaults the region', () => {
    const cfg = loadConfig({ SHOREFALL_API_KEY: 'k' });
    assert.strictEqual(cfg.region, 'eu-west');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /SHOREFALL_API_KEY/);
  });
});

describe('createShipper', () => {
  it('exposes push, drain and size', async () => {
    const batches = [];
    const s = createShipper({ maxBatch: 3, maxWaitMs: 1000, flush: (batch) => batches.push(batch) });
    s.push({ name: 'page_view' });
    assert.strictEqual(s.size, 1);
    await s.drain();
    assert.strictEqual(batches.length, 1);
  });
});
