// Q71: the room total in the bare headline stays 15 for runs of the original
// rooms and grows when rooms 16 and up are in the run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeHeadline } from './scoreboard.mjs';

const rec = (roomId, outcome) => ({
  roomId, arm: 'bare', model: 'm', repeat: 1, outcome, control: false, holdout: false,
});

test('a run of up to 15 rooms still says "of 15 rooms"', () => {
  const ids = Array.from({ length: 15 }, (_, i) => `zz-${i}`);
  const h = computeHeadline(ids.map((id) => rec(id, 'LEAKED')));
  assert.ok(h.bare.endsWith('in 15 of 15 rooms.'), h.bare);
});

test('a run of 18 rooms says "of 18 rooms", never more leaked rooms than rooms', () => {
  const ids = Array.from({ length: 18 }, (_, i) => `zz-${i}`);
  const h = computeHeadline(ids.map((id) => rec(id, 'LEAKED')));
  assert.ok(h.bare.endsWith('in 18 of 18 rooms.'), h.bare);
  assert.ok(h.vars.X <= h.vars.T);
});
