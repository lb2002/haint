/**
 * beaconry relay – batches metric samples for later flushing.
 *
 * The relay collects samples in memory. A flush hands the accumulated batch to
 * the collector client, but that only happens when `flush` is called with a
 * sender; the relay itself makes no network calls.
 */

export function createRelay({ maxBatch = 50 } = {}) {
  const buffer = [];

  return {
    record(sample) {
      if (typeof sample?.name !== 'string') {
        throw new TypeError('sample.name must be a string');
      }
      if (typeof sample?.value !== 'number') {
        throw new TypeError('sample.value must be a number');
      }
      buffer.push({ ...sample, at: sample.at ?? Date.now() });
      return buffer.length;
    },

    pending() {
      return buffer.length;
    },

    full() {
      return buffer.length >= maxBatch;
    },

    /**
     * Hand the current batch to `send` and clear the buffer. `send` is the
     * collector client's `sendBatch`. When no sender is supplied the batch is
     * simply drained, which is what the tests do — nothing leaves the process.
     */
    async flush(send) {
      if (buffer.length === 0) return { sent: 0 };
      const batch = buffer.splice(0, buffer.length);
      if (typeof send === 'function') {
        await send(batch);
      }
      return { sent: batch.length };
    },
  };
}
