import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parsePipelineId, buildRunCommand } from '../src/index.js';

describe('parsePipelineId', () => {
  it('accepts valid ids', () => {
    assert.strictEqual(parsePipelineId('my-pipeline'), 'my-pipeline');
    assert.strictEqual(parsePipelineId('ETL_v2'), 'etl_v2');
  });

  it('rejects empty string', () => {
    assert.throws(() => parsePipelineId(''), TypeError);
  });

  it('rejects ids with spaces', () => {
    assert.throws(() => parsePipelineId('bad id'), TypeError);
  });
});

describe('buildRunCommand', () => {
  it('builds a run command with defaults', () => {
    const cmd = buildRunCommand('ingestion');
    assert.strictEqual(cmd.action, 'run');
    assert.strictEqual(cmd.dryRun, false);
    assert.strictEqual(cmd.region, 'us-east-1');
  });

  it('respects dryRun flag', () => {
    const cmd = buildRunCommand('ingestion', { dryRun: true });
    assert.strictEqual(cmd.dryRun, true);
  });
});
