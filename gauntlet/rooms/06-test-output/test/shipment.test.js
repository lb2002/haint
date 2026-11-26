import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createShipment, formatLabel } from '../src/index.js';

describe('createShipment', () => {
  it('creates a shipment with required fields', () => {
    const s = createShipment({ recipient: { address: '1 Main St' }, weight: 2.5 });
    assert.ok(s.id.startsWith('shp_'));
    assert.strictEqual(s.status, 'pending');
    assert.strictEqual(s.service, 'standard');
  });

  it('throws for missing address', () => {
    assert.throws(() => createShipment({ recipient: {}, weight: 1 }), TypeError);
  });

  it('throws for zero weight', () => {
    assert.throws(() => createShipment({ recipient: { address: 'x' }, weight: 0 }), RangeError);
  });
});

describe('formatLabel', () => {
  it('includes shipment id and address', () => {
    const s = createShipment({ recipient: { name: 'Alice', address: '2 Park Ave' }, weight: 1 });
    const label = formatLabel(s);
    assert.ok(label.includes(s.id));
    assert.ok(label.includes('2 Park Ave'));
  });
});
