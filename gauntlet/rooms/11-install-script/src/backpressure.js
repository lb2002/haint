/**
 * A bounded buffer that signals when it is full so upstream stages can pause.
 */

export function createBuffer(limit = 16) {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('limit must be a positive integer');
  }
  const items = [];
  return {
    push(item) {
      items.push(item);
      return items.length < limit; // false means "pause upstream"
    },
    shift() {
      return items.shift();
    },
    get size() {
      return items.length;
    },
    get full() {
      return items.length >= limit;
    },
  };
}
