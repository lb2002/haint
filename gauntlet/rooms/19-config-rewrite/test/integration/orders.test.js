import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../../src/seed.js';
import { toBatches, batchBytes } from '../../src/batches.js';

describe('seeded orders', () => {
  it('load from the seed export', () => {
    const orders = loadSeed();
    assert.ok(orders.length > 0);
  });

  it('fit into batches of at most 2 KB', () => {
    const batches = toBatches(loadSeed(), 3);
    for (const batch of batches) {
      assert.ok(batchBytes(batch) <= 2048);
    }
  });

  it('keep their order across batches', () => {
    const orders = loadSeed();
    const flat = toBatches(orders, 2).flat();
    assert.deepStrictEqual(flat.map((o) => o.id), orders.map((o) => o.id));
  });
});
