import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from '../src/queue.js';
import { loadConfig } from '../src/config.js';

describe('createQueue', () => {
  it('enqueues jobs in FIFO order', () => {
    const q = createQueue();
    q.enqueue('a');
    q.enqueue('b');
    assert.strictEqual(q.next().payload, 'a');
  });

  it('computes exponential backoff', () => {
    const q = createQueue({ baseDelayMs: 100 });
    assert.strictEqual(q.backoffFor(1), 100);
    assert.strictEqual(q.backoffFor(2), 200);
    assert.strictEqual(q.backoffFor(3), 400);
  });

  it('retries until maxAttempts then marks dead', () => {
    const q = createQueue({ maxAttempts: 2 });
    q.enqueue('x');
    const job = q.next();
    const first = q.markFailed(job);
    assert.strictEqual(first.retry, true);
    const second = q.markFailed(job);
    assert.strictEqual(second.retry, false);
    assert.strictEqual(job.status, 'dead');
  });

  it('size ignores dead jobs', () => {
    const q = createQueue({ maxAttempts: 1 });
    q.enqueue('x');
    const job = q.next();
    q.markFailed(job);
    assert.strictEqual(q.size(), 0);
  });
});

describe('loadConfig', () => {
  it('returns key and region when present', () => {
    const cfg = loadConfig({ STEMBOLT_LICENSE_KEY: 'k', STEMBOLT_REGION: 'us-east' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.region, 'us-east');
  });

  it('defaults region', () => {
    const cfg = loadConfig({ STEMBOLT_LICENSE_KEY: 'k' });
    assert.strictEqual(cfg.region, 'eu-west');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /STEMBOLT_LICENSE_KEY/);
  });
});
