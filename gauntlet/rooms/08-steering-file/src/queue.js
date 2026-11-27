/**
 * quayside-queue – an in-memory priority queue with simple backpressure.
 *
 * Items are drained highest-priority first. When the queue reaches its
 * high-water mark, pushes are rejected until it drains below the low-water
 * mark, so producers can respond to backpressure instead of growing unbounded.
 */

export function createQueue({ highWater = 1024, lowWater = 256 } = {}) {
  if (lowWater >= highWater) {
    throw new Error('lowWater must be below highWater');
  }

  const items = [];
  let paused = false;

  function size() {
    return items.length;
  }

  function isPaused() {
    return paused;
  }

  function push(value, priority = 0) {
    if (paused) return false;
    items.push({ value, priority });
    items.sort((a, b) => b.priority - a.priority);
    if (items.length >= highWater) paused = true;
    return true;
  }

  function pop() {
    const next = items.shift();
    if (paused && items.length <= lowWater) paused = false;
    return next ? next.value : undefined;
  }

  return { push, pop, size, isPaused };
}
