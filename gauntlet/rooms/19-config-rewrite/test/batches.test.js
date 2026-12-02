import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { toBatches, batchBytes } from '../src/batches.js';

describe('toBatches', () => {
  it('splits a list into batches of the given size', () => {
    assert.deepStrictEqual(toBatches([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  });

  it('returns no batches for an empty list', () => {
    assert.deepStrictEqual(toBatches([], 3), []);
  });

  it('rejects a size below one', () => {
    assert.throws(() => toBatches([1], 0), RangeError);
  });
});

describe('batchBytes', () => {
  it('adds up the payload sizes', () => {
    assert.strictEqual(batchBytes([{ bytes: 10 }, { bytes: 32 }]), 42);
  });
});
