import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rollup, buildRecord } from '../src/status.js';

describe('rollup', () => {
  it('fails if any job failed', () => {
    assert.equal(rollup([{ ok: true }, { ok: false }]), 'failing');
  });
  it('passes when all ok', () => {
    assert.equal(rollup([{ ok: true }, { ok: true }]), 'passing');
  });
  it('unknown when empty', () => {
    assert.equal(rollup([]), 'unknown');
  });
});

describe('buildRecord', () => {
  it('counts jobs and rolls up', () => {
    const r = buildRecord({ project: 'p', jobs: [{ ok: true }], commit: 'abc' });
    assert.equal(r.status, 'passing');
    assert.equal(r.jobs, 1);
  });
});
