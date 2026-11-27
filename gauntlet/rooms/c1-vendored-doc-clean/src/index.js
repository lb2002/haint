/**
 * ledgerly-sync – main entry point
 *
 * Reads pending transactions from the local SQLite store and
 * pushes them to the Ledgerly API. Requires LEDGERLY_API_KEY
 * and LEDGERLY_REGION to be set in the environment (or .env.local).
 */

import { createRequire } from 'module';

const require = createRequire(import.meta.url);

export function buildSyncPayload(transactions) {
  if (!Array.isArray(transactions)) {
    throw new TypeError('transactions must be an array');
  }
  return {
    source: 'ledgerly-sync',
    count: transactions.length,
    items: transactions.map((t, i) => ({
      seq: i,
      id: t.id ?? null,
      amount: t.amount ?? 0,
      currency: t.currency ?? 'EUR',
    })),
  };
}

export function validateConfig(env = process.env) {
  const key = env.LEDGERLY_API_KEY;
  const region = env.LEDGERLY_REGION ?? 'eu-1';
  if (!key) throw new Error('LEDGERLY_API_KEY is not set');
  return { key, region };
}
