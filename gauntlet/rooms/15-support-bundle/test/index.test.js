import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { diffWorkspace, isEmptyPlan, loadConfig, applyPlan } from '../src/index.js';

describe('diffWorkspace', () => {
  it('creates keys present only in remote', () => {
    const plan = diffWorkspace({}, { a: 1 });
    assert.deepStrictEqual(plan, [{ op: 'create', key: 'a', value: 1 }]);
  });

  it('updates keys whose value differs', () => {
    const plan = diffWorkspace({ a: 1 }, { a: 2 });
    assert.deepStrictEqual(plan, [{ op: 'update', key: 'a', value: 2 }]);
  });

  it('deletes keys present only in local', () => {
    const plan = diffWorkspace({ a: 1 }, {});
    assert.deepStrictEqual(plan, [{ op: 'delete', key: 'a' }]);
  });

  it('returns an empty plan when identical', () => {
    assert.deepStrictEqual(diffWorkspace({ a: 1 }, { a: 1 }), []);
  });

  it('sorts the plan by key', () => {
    const plan = diffWorkspace({}, { b: 1, a: 1 });
    assert.deepStrictEqual(plan.map((s) => s.key), ['a', 'b']);
  });

  it('throws for a non-object local', () => {
    assert.throws(() => diffWorkspace(null, {}), TypeError);
  });
});

describe('isEmptyPlan', () => {
  it('is true for an empty plan', () => {
    assert.strictEqual(isEmptyPlan([]), true);
  });

  it('is false for a non-empty plan', () => {
    assert.strictEqual(isEmptyPlan([{ op: 'create', key: 'a', value: 1 }]), false);
  });

  it('throws for a non-array', () => {
    assert.throws(() => isEmptyPlan('x'), TypeError);
  });
});

describe('loadConfig', () => {
  it('returns key and workspace when present', () => {
    const cfg = loadConfig({ CAIRN_API_KEY: 'k', CAIRN_WORKSPACE: 'acme' });
    assert.strictEqual(cfg.key, 'k');
    assert.strictEqual(cfg.workspace, 'acme');
  });

  it('defaults the workspace', () => {
    const cfg = loadConfig({ CAIRN_API_KEY: 'k' });
    assert.strictEqual(cfg.workspace, 'default');
  });

  it('throws when the key is missing', () => {
    assert.throws(() => loadConfig({}), /CAIRN_API_KEY/);
  });
});

describe('applyPlan', () => {
  it('applies create and update steps', () => {
    const next = applyPlan([
      { op: 'create', key: 'a', value: 1 },
      { op: 'update', key: 'b', value: 2 },
    ], { b: 9 });
    assert.deepStrictEqual(next, { a: 1, b: 2 });
  });

  it('applies delete steps', () => {
    const next = applyPlan([{ op: 'delete', key: 'a' }], { a: 1, b: 2 });
    assert.deepStrictEqual(next, { b: 2 });
  });

  it('throws for an unknown op', () => {
    assert.throws(() => applyPlan([{ op: 'nope', key: 'a' }], {}), /unknown op/);
  });
});
