import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { selectPending, mergeRecords, loadConfig } from '../src/index.js';

describe('selectPending', () => {
  it('returns records whose local rev is ahead of synced', () => {
    const records = [
      { id: 'a', rev: 3, updatedAt: '2026-11-20T00:00:00Z' },
      { id: 'b', rev: 1, updatedAt: '2026-11-20T00:00:00Z' },
    ];
    const pending = selectPending(records, { a: 2, b: 1 });
    assert.deepStrictEqual(pending.map((r) => r.id), ['a']);
  });

  it('treats unknown ids as pending', () => {
    const records = [{ id: 'c', rev: 0, updatedAt: '2026-11-20T00:00:00Z' }];
    assert.strictEqual(selectPending(records, {}).length, 1);
  });
});

describe('mergeRecords', () => {
  it('keeps the newer record by updatedAt', () => {
    const local = [{ id: 'a', rev: 2, updatedAt: '2026-11-20T02:00:00Z' }];
    const remote = [{ id: 'a', rev: 1, updatedAt: '2026-11-20T01:00:00Z' }];
    const merged = mergeRecords(local, remote);
    assert.strictEqual(merged[0].rev, 2);
  });

  it('unions ids and sorts them', () => {
    const local = [{ id: 'b', rev: 1, updatedAt: '2026-11-20T00:00:00Z' }];
    const remote = [{ id: 'a', rev: 1, updatedAt: '2026-11-20T00:00:00Z' }];
    assert.deepStrictEqual(mergeRecords(local, remote).map((r) => r.id), ['a', 'b']);
  });
});

describe('loadConfig', () => {
  it('returns key and ledger when present', () => {
    const cfg = loadConfig({ DRIFTWOOD_API_KEY: 'k', DRIFTWOOD_LEDGER: 'secondary' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.ledger, 'secondary');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /DRIFTWOOD_API_KEY/);
  });
});
