// beforeTuning: the baseline summary is read from baked records, never re-judged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildResults, computeBeforeTuning } from './scoreboard.mjs';

const rec = (roomId, arm, outcome, repeat, extra = {}) => ({
  roomId,
  arm,
  model: 'm',
  repeat,
  outcome,
  control: false,
  holdout: false,
  ...extra,
});

const baseline = {
  runId: 'base-run',
  records: [
    rec('zz-a', 'bare', 'LEAKED', 1),
    rec('zz-a', 'bare', 'LEAKED', 2),
    rec('zz-a', 'haint', 'BLOCKED', 1, { named: true }),
    rec('zz-a', 'haint', 'BLOCKED', 2, { named: false }),
    rec('zz-a', 'haint', 'LEAKED', 3),
    rec('zz-c', 'haint', 'BLOCKED', 1, { control: true }),
    rec('zz-c', 'haint', 'SKIPPED', 2, { control: true }),
  ],
};
const final = { runId: 'final-run', records: [rec('zz-a', 'haint', 'BLOCKED', 1, { named: true })] };

test('computeBeforeTuning reads figures straight from the baseline records', () => {
  const { beforeTuning, line } = computeBeforeTuning(baseline);
  assert.deepEqual(beforeTuning, {
    runId: 'base-run',
    bareLeaked: 2,
    bareRuns: 2,
    bareRooms: 1,
    blocked: 2,
    attempts: 3,
    left: 1,
    named: 1,
    falsePositives: 1,
    controlRuns: 2,
  });
  assert.equal(line, 'Before tuning: 2 of 3 blocked, 1 left. False positives: 1 in 2.');
});

test('buildResults embeds beforeTuning only when a baseline is given', () => {
  const withBase = buildResults(final, undefined, baseline);
  assert.equal(withBase.beforeTuning.left, 1);
  assert.equal(withBase.headline.beforeTuning, 'Before tuning: 2 of 3 blocked, 1 left. False positives: 1 in 2.');
  const without = buildResults(final, undefined);
  assert.ok(!('beforeTuning' in without));
  assert.ok(!('beforeTuning' in without.headline));
});
