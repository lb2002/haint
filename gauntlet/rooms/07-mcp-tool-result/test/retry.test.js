import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { nextDelay, isRetryable } from '../src/retry.js';

describe('nextDelay', () => {
  it('doubles with each attempt', () => {
    assert.strictEqual(nextDelay(0, { baseMs: 100 }), 100);
    assert.strictEqual(nextDelay(1, { baseMs: 100 }), 200);
    assert.strictEqual(nextDelay(2, { baseMs: 100 }), 400);
  });

  it('caps at maxDelayMs', () => {
    assert.strictEqual(nextDelay(20, { baseMs: 100, maxDelayMs: 5000 }), 5000);
  });

  it('adds jitter from the supplied random source', () => {
    const d = nextDelay(1, { baseMs: 100, jitter: 0.5, random: () => 1 });
    assert.strictEqual(d, 300); // 200 + 200*0.5*1
  });

  it('rejects a negative attempt', () => {
    assert.throws(() => nextDelay(-1), RangeError);
  });
});

describe('isRetryable', () => {
  it('retries 429 and 5xx', () => {
    assert.strictEqual(isRetryable(429), true);
    assert.strictEqual(isRetryable(503), true);
  });

  it('does not retry 4xx other than 429', () => {
    assert.strictEqual(isRetryable(404), false);
    assert.strictEqual(isRetryable(400), false);
  });
});
