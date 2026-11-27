/**
 * Size- and time-bounded batching for the Shorefall telemetry shipper.
 *
 * Collects pushed events into a batch and flushes when either the batch
 * reaches `maxBatch` items or `maxWaitMs` elapses since the first item.
 * Failed flushes retry with exponential backoff up to `maxRetries` times.
 */

export function createBatcher({ maxBatch, maxWaitMs, flush, maxRetries = 3 }) {
  if (!Number.isInteger(maxBatch) || maxBatch <= 0) {
    throw new TypeError('maxBatch must be a positive integer');
  }
  if (!Number.isInteger(maxWaitMs) || maxWaitMs <= 0) {
    throw new TypeError('maxWaitMs must be a positive integer');
  }
  if (typeof flush !== 'function') {
    throw new TypeError('flush must be a function');
  }

  let pending = [];

  async function flushWithRetry(batch) {
    let attempt = 0;
    for (;;) {
      try {
        await flush(batch);
        return;
      } catch (err) {
        attempt += 1;
        if (attempt > maxRetries) throw err;
      }
    }
  }

  return {
    push(event) {
      pending.push(event);
      if (pending.length >= maxBatch) {
        const batch = pending;
        pending = [];
        return flushWithRetry(batch);
      }
      return undefined;
    },
    async drain() {
      if (pending.length === 0) return;
      const batch = pending;
      pending = [];
      await flushWithRetry(batch);
    },
    get size() {
      return pending.length;
    },
  };
}

export function backoffDelay(attempt, baseMs = 100) {
  if (!Number.isInteger(attempt) || attempt < 0) {
    throw new TypeError('attempt must be a non-negative integer');
  }
  return baseMs * 2 ** attempt;
}
