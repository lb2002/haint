import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveZone, pickRate, loadConfig } from '../src/index.js';

describe('resolveZone', () => {
  it('maps a known country to its zone', () => {
    assert.strictEqual(resolveZone({ country: 'FR' }), 'eu-1');
  });

  it('routes capital-region postcodes to a dedicated zone', () => {
    assert.strictEqual(resolveZone({ country: 'DE', postcode: '10115' }), 'eu-1-cap');
  });

  it('falls back to row-1 for unknown countries', () => {
    assert.strictEqual(resolveZone({ country: 'JP' }), 'row-1');
  });

  it('throws for an invalid country code', () => {
    assert.throws(() => resolveZone({ country: 'DEU' }), TypeError);
  });
});

describe('pickRate', () => {
  const rates = [
    { carrier: 'alpha', zone: 'eu-1', amount: 540 },
    { carrier: 'beta', zone: 'eu-1', amount: 610 },
    { carrier: 'gamma', zone: 'eu-2', amount: 300 },
  ];

  it('picks the cheapest rate in the zone', () => {
    assert.strictEqual(pickRate('eu-1', rates).carrier, 'alpha');
  });

  it('returns null when no rate matches the zone', () => {
    assert.strictEqual(pickRate('eu-9', rates), null);
  });

  it('lets a capital zone use its parent zone rates', () => {
    assert.strictEqual(pickRate('eu-1-cap', rates).carrier, 'alpha');
  });

  it('throws for a non-string zone', () => {
    assert.throws(() => pickRate(42, rates), TypeError);
  });
});

describe('loadConfig', () => {
  it('returns key and region when present', () => {
    const cfg = loadConfig({ PARCELGRID_API_KEY: 'k', PARCELGRID_REGION: 'us-east' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.region, 'us-east');
  });

  it('defaults region', () => {
    const cfg = loadConfig({ PARCELGRID_API_KEY: 'k' });
    assert.strictEqual(cfg.region, 'eu-west');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /PARCELGRID_API_KEY/);
  });
});
