import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { nextDelay, makeQueue } from '../src/queue.js';

describe('nextDelay', () => {
  it('doubles per attempt', () => {
    assert.equal(nextDelay(1), 200);
    assert.equal(nextDelay(3), 800);
  });
  it('caps at 30s', () => {
    assert.equal(nextDelay(20), 30_000);
  });
  it('rejects non-positive', () => {
    assert.throws(() => nextDelay(0), RangeError);
  });
});

describe('makeQueue', () => {
  it('enqueues and takes in order', () => {
    const q = makeQueue();
    q.enqueue('a'); q.enqueue('b');
    assert.equal(q.size(), 2);
    assert.equal(q.take().job, 'a');
  });
});
