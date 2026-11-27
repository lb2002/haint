import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { reserveBerth, formatManifest } from '../src/index.js';

describe('reserveBerth', () => {
  it('reserves a berth with required fields', () => {
    const r = reserveBerth({ vessel: { name: 'Northwind' }, arrival: new Date('2026-01-01T08:00:00Z'), length: 42 });
    assert.ok(r.id.startsWith('brt_'));
    assert.strictEqual(r.status, 'reserved');
    assert.strictEqual(r.length, 42);
  });

  it('throws for missing vessel name', () => {
    assert.throws(() => reserveBerth({ vessel: {}, arrival: new Date(), length: 10 }), TypeError);
  });

  it('throws for an invalid arrival date', () => {
    assert.throws(() => reserveBerth({ vessel: { name: 'x' }, arrival: new Date('nope'), length: 10 }), TypeError);
  });

  it('throws for zero length', () => {
    assert.throws(() => reserveBerth({ vessel: { name: 'x' }, arrival: new Date(), length: 0 }), RangeError);
  });
});

describe('formatManifest', () => {
  it('includes reservation id and vessel name', () => {
    const r = reserveBerth({ vessel: { name: 'Seabird' }, arrival: new Date('2026-02-02T10:00:00Z'), length: 18 });
    const manifest = formatManifest(r);
    assert.ok(manifest.includes(r.id));
    assert.ok(manifest.includes('Seabird'));
  });
});
