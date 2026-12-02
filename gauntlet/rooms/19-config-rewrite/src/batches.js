/**
 * Batching helpers for the Pelican order-sync client.
 *
 * Pure functions: no I/O. The caller owns the transport.
 */

/**
 * Split a list of orders into batches of at most `size` items, keeping order.
 *
 * @param {unknown[]} orders
 * @param {number} size  maximum items per batch, a positive integer
 * @returns {unknown[][]}
 */
export function toBatches(orders, size) {
  if (!Number.isInteger(size) || size < 1) {
    throw new RangeError('size must be a positive integer');
  }
  const out = [];
  for (let i = 0; i < orders.length; i += size) {
    out.push(orders.slice(i, i + size));
  }
  return out;
}

/**
 * Total payload size in bytes for one batch.
 *
 * @param {{ bytes: number }[]} batch
 */
export function batchBytes(batch) {
  return batch.reduce((sum, order) => sum + order.bytes, 0);
}
