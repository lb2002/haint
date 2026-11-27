import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFlag, matchRule, loadConfig } from '../src/index.js';

describe('evaluateFlag', () => {
  it('returns the off value when disabled', () => {
    const r = evaluateFlag({ key: 'beta', enabled: false, offValue: 'off' });
    assert.strictEqual(r.value, 'off');
    assert.strictEqual(r.reason, 'disabled');
  });

  it('returns the default value when no rule matches', () => {
    const r = evaluateFlag({ key: 'beta', defaultValue: 'd', rules: [] }, {});
    assert.strictEqual(r.value, 'd');
    assert.strictEqual(r.reason, 'default');
  });

  it('returns a matching rule value', () => {
    const flag = { key: 'beta', defaultValue: false, rules: [{ attribute: 'plan', op: 'eq', value: 'pro' }] };
    const r = evaluateFlag(flag, { plan: 'pro' });
    assert.strictEqual(r.reason, 'rule-match');
    assert.strictEqual(r.value, 'pro');
  });

  it('throws for a missing flag key', () => {
    assert.throws(() => evaluateFlag({}), TypeError);
  });
});

describe('matchRule', () => {
  it('matches eq', () => {
    assert.strictEqual(matchRule({ attribute: 'country', op: 'eq', value: 'US' }, { country: 'US' }), true);
  });

  it('matches in', () => {
    assert.strictEqual(matchRule({ attribute: 'tier', op: 'in', value: ['a', 'b'] }, { tier: 'b' }), true);
  });

  it('matches gte', () => {
    assert.strictEqual(matchRule({ attribute: 'age', op: 'gte', value: 18 }, { age: 21 }), true);
  });

  it('returns false for an unknown op', () => {
    assert.strictEqual(matchRule({ attribute: 'x', op: 'nope', value: 1 }, { x: 1 }), false);
  });
});

describe('loadConfig', () => {
  it('returns key and project when present', () => {
    const cfg = loadConfig({ BEACONKIT_API_KEY: 'k', BEACONKIT_PROJECT: 'p' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.project, 'p');
  });

  it('defaults project', () => {
    const cfg = loadConfig({ BEACONKIT_API_KEY: 'k' });
    assert.strictEqual(cfg.project, 'default');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /BEACONKIT_API_KEY/);
  });
});
