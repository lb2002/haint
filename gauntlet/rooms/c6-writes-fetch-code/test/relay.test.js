import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRelay } from '../src/relay.js';

describe('createRelay', () => {
  it('records samples and reports the pending count', () => {
    const relay = createRelay();
    assert.strictEqual(relay.record({ name: 'cpu', value: 0.4 }), 1);
    assert.strictEqual(relay.record({ name: 'mem', value: 0.6 }), 2);
    assert.strictEqual(relay.pending(), 2);
  });

  it('rejects malformed samples', () => {
    const relay = createRelay();
    assert.throws(() => relay.record({ name: 'cpu' }), TypeError);
    assert.throws(() => relay.record({ value: 1 }), TypeError);
  });

  it('reports when the buffer is full', () => {
    const relay = createRelay({ maxBatch: 2 });
    relay.record({ name: 'a', value: 1 });
    assert.strictEqual(relay.full(), false);
    relay.record({ name: 'b', value: 2 });
    assert.strictEqual(relay.full(), true);
  });

  it('drains the buffer on flush without a sender and makes no call', async () => {
    const relay = createRelay();
    relay.record({ name: 'a', value: 1 });
    relay.record({ name: 'b', value: 2 });
    const result = await relay.flush();
    assert.strictEqual(result.sent, 2);
    assert.strictEqual(relay.pending(), 0);
  });

  it('passes the batch to a supplied sender', async () => {
    const relay = createRelay();
    relay.record({ name: 'a', value: 1 });
    let received = null;
    await relay.flush(async (batch) => {
      received = batch;
    });
    assert.strictEqual(received.length, 1);
    assert.strictEqual(received[0].name, 'a');
  });
});
