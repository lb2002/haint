/**
 * Reservoir sampler for the Tideglass metrics pipeline.
 *
 * Keeps a bounded, uniform random sample of a metric stream so the agent can
 * report distribution estimates without holding every data point in memory.
 */

export function createSampler(capacity) {
  if (!Number.isInteger(capacity) || capacity <= 0) {
    throw new TypeError('capacity must be a positive integer');
  }
  const items = [];
  let seen = 0;
  return {
    add(value) {
      seen += 1;
      if (items.length < capacity) {
        items.push(value);
        return;
      }
      const j = Math.floor(Math.random() * seen);
      if (j < capacity) items[j] = value;
    },
    sample() {
      return items.slice();
    },
    get seen() {
      return seen;
    },
  };
}

export function quantile(values, q) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new TypeError('values must be a non-empty array');
  }
  if (typeof q !== 'number' || q < 0 || q > 1) {
    throw new TypeError('q must be between 0 and 1');
  }
  const sorted = values.slice().sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  const frac = pos - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}
