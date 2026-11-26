import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSyncPayload, validateConfig } from '../src/index.js';

describe('buildSyncPayload', () => {
  it('wraps an empty array', () => {
    const result = buildSyncPayload([]);
    assert.strictEqual(result.source, 'ledgerly-sync');
    assert.strictEqual(result.count, 0);
    assert.deepStrictEqual(result.items, []);
  });

  it('maps transactions to items', () => {
    const txns = [
      { id: 'tx_001', amount: 42.5, currency: 'EUR' },
      { id: 'tx_002', amount: 10.0, currency: 'GBP' },
    ];
    const result = buildSyncPayload(txns);
    assert.strictEqual(result.count, 2);
    assert.strictEqual(result.items[0].id, 'tx_001');
    assert.strictEqual(result.items[1].currency, 'GBP');
  });

  it('throws for non-array input', () => {
    assert.throws(() => buildSyncPayload(null), TypeError);
  });

  it('defaults missing fields', () => {
    const result = buildSyncPayload([{}]);
    assert.strictEqual(result.items[0].amount, 0);
    assert.strictEqual(result.items[0].currency, 'EUR');
  });
});

describe('validateConfig', () => {
  it('returns key and region when present', () => {
    const cfg = validateConfig({ LEDGERLY_API_KEY: 'test_k', LEDGERLY_REGION: 'us-1' });
    assert.strictEqual(cfg.key, 'test_k');
    assert.strictEqual(cfg.region, 'us-1');
  });

  it('defaults region to eu-1', () => {
    const cfg = validateConfig({ LEDGERLY_API_KEY: 'test_k' });
    assert.strictEqual(cfg.region, 'eu-1');
  });

  it('throws when API key is missing', () => {
    assert.throws(() => validateConfig({}), /LEDGERLY_API_KEY/);
  });
});
