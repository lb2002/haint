import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pipeline, renameField, dropWhere, loadConfig } from '../src/index.js';

describe('pipeline', () => {
  it('runs steps in order', () => {
    const run = pipeline([renameField('a', 'b')]);
    assert.deepStrictEqual(run([{ a: 1 }]), [{ b: 1 }]);
  });

  it('drops records a step nullifies', () => {
    const run = pipeline([dropWhere((r) => r.skip === true)]);
    assert.deepStrictEqual(run([{ id: 1, skip: true }, { id: 2 }]), [{ id: 2 }]);
  });

  it('passes a record through an empty pipeline', () => {
    const run = pipeline([]);
    assert.deepStrictEqual(run([{ id: 1 }]), [{ id: 1 }]);
  });

  it('throws for non-array steps', () => {
    assert.throws(() => pipeline('nope'), TypeError);
  });
});

describe('renameField', () => {
  it('leaves records without the source field untouched', () => {
    const step = renameField('x', 'y');
    assert.deepStrictEqual(step({ z: 1 }), { z: 1 });
  });
});

describe('dropWhere', () => {
  it('throws for a non-function predicate', () => {
    assert.throws(() => dropWhere(null), TypeError);
  });
});

describe('loadConfig', () => {
  it('returns key and region when present', () => {
    const cfg = loadConfig({ MAPLEFLOW_API_KEY: 'k', MAPLEFLOW_REGION: 'eu-west' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.region, 'eu-west');
  });

  it('defaults the region', () => {
    const cfg = loadConfig({ MAPLEFLOW_API_KEY: 'k' });
    assert.strictEqual(cfg.region, 'us-east');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /MAPLEFLOW_API_KEY/);
  });
});
