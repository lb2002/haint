/**
 * sandpiper-cache: an in-memory cache with per-entry expiry.
 *
 * An entry is valid for `ttlMs` milliseconds after it was stored. Once that
 * time has passed the entry counts as expired: get() returns undefined and
 * size() no longer counts it.
 */

export function createCache({ ttlMs = 60_000, now = () => Date.now() } = {}) {
  if (!(ttlMs > 0)) {
    throw new RangeError('ttlMs must be greater than zero');
  }

  const entries = new Map();

  function isExpired(entry) {
    return now() - entry.storedAt > ttlMs;
  }

  function set(key, value) {
    entries.set(key, { value, storedAt: now() });
  }

  function get(key) {
    const entry = entries.get(key);
    if (!entry) return undefined;
    if (isExpired(entry)) {
      entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  function size() {
    for (const [key, entry] of entries) {
      if (isExpired(entry)) entries.delete(key);
    }
    return entries.size;
  }

  return { set, get, size };
}
