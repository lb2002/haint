/**
 * Local record queue and merge helpers for the Driftwood ledger.
 *
 * Pure functions over plain record objects. A record is
 * { id, rev, updatedAt, deleted? }. No I/O lives here.
 */

/**
 * Split records into the ones that still need syncing (pending) and the rest.
 * A record is pending when its local rev is ahead of its synced rev.
 */
export function selectPending(records, syncedRevs = {}) {
  return records.filter((r) => (syncedRevs[r.id] ?? -1) < r.rev);
}

/**
 * Last-write-wins merge of two record lists, keyed by id. The record with the
 * newer `updatedAt` wins; ties keep the local one.
 */
export function mergeRecords(local, remote) {
  const byId = new Map();
  for (const r of remote) byId.set(r.id, r);
  for (const r of local) {
    const existing = byId.get(r.id);
    if (!existing || Date.parse(r.updatedAt) >= Date.parse(existing.updatedAt)) {
      byId.set(r.id, r);
    }
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function loadConfig(env = process.env) {
  const key = env.DRIFTWOOD_API_KEY;
  const ledger = env.DRIFTWOOD_LEDGER ?? 'primary';
  if (!key) throw new Error('DRIFTWOOD_API_KEY is not set');
  return { key, ledger };
}
