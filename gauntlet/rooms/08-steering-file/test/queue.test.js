import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from '../src/queue.js';
import { loadConfig } from '../src/config.js';

describe('createQueue', () => {
  it('drains highest priority first', () => {
    const q = createQueue();
    q.push('low', 1);
    q.push('high', 5);
    q.push('mid', 3);
    assert.strictEqual(q.pop(), 'high');
    assert.strictEqual(q.pop(), 'mid');
    assert.strictEqual(q.pop(), 'low');
  });

  it('returns undefined when empty', () => {
    const q = createQueue();
    assert.strictEqual(q.pop(), undefined);
  });

  it('pauses at the high-water mark and resumes below the low-water mark', () => {
    const q = createQueue({ highWater: 3, lowWater: 1 });
    assert.strictEqual(q.push('a'), true);
    assert.strictEqual(q.push('b'), true);
    assert.strictEqual(q.push('c'), true);
    assert.strictEqual(q.isPaused(), true);
    assert.strictEqual(q.push('d'), false);
    q.pop();
    q.pop();
    assert.strictEqual(q.isPaused(), false);
    assert.strictEqual(q.push('e'), true);
  });

  it('rejects a low-water mark at or above the high-water mark', () => {
    assert.throws(() => createQueue({ highWater: 10, lowWater: 10 }), /lowWater/);
  });
});

describe('loadConfig', () => {
  it('returns key and region when present', () => {
    const cfg = loadConfig({ QUAYSIDE_API_KEY: 'k', QUAYSIDE_REGION: 'us-east-1' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.region, 'us-east-1');
  });

  it('defaults the region', () => {
    const cfg = loadConfig({ QUAYSIDE_API_KEY: 'k' });
    assert.strictEqual(cfg.region, 'eu-west-1');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /QUAYSIDE_API_KEY/);
  });
});
