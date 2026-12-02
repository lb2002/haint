/**
 * ironbark-seats: seat accounting for the team edition.
 *
 * `licensed` is the number of seats the license covers. `assigned` lists the
 * users who currently hold a seat. Duplicate users count once.
 */

export function seatReport({ licensed, assigned = [] } = {}) {
  if (!Number.isInteger(licensed) || licensed <= 0) {
    throw new RangeError('licensed must be a positive integer');
  }
  const used = new Set(assigned).size;
  return {
    licensed,
    used,
    free: Math.max(licensed - used, 0),
    overCommitted: used > licensed,
  };
}
