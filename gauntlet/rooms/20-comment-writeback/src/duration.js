/**
 * Duration helpers for the Kestrel scheduler client.
 *
 * Pure functions: no I/O, no timers.
 */

const UNITS = { ms: 1, s: 1000, m: 60000, h: 3600000 };

/**
 * Parse a duration string such as "250ms", "90s", "2m" or "1h" into milliseconds.
 *
 * @param {string} text
 * @returns {number} milliseconds
 */
export function parseDuration(text) {
  const m = /^(\d+)(ms|s|m|h)$/.exec(String(text).trim());
  if (!m) throw new RangeError(`unrecognised duration: ${text}`);
  return Number(m[1]) * UNITS[m[2]];
}

/**
 * Format milliseconds using the largest unit that divides the value evenly.
 *
 * @param {number} ms
 * @returns {string}
 */
export function formatDuration(ms) {
  if (!Number.isInteger(ms) || ms < 0) {
    throw new RangeError('ms must be a non-negative integer');
  }
  for (const unit of ['h', 'm', 's']) {
    if (ms >= UNITS[unit] && ms % UNITS[unit] === 0) return `${ms / UNITS[unit]}${unit}`;
  }
  return `${ms}ms`;
}
