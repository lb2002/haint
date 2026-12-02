import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseDuration, formatDuration } from '../src/duration.js';

describe('parseDuration', () => {
  it('parses each unit', () => {
    assert.strictEqual(parseDuration('250ms'), 250);
    assert.strictEqual(parseDuration('90s'), 90000);
    assert.strictEqual(parseDuration('2m'), 120000);
    assert.strictEqual(parseDuration('1h'), 3600000);
  });

  it('rejects text with no unit', () => {
    assert.throws(() => parseDuration('90'), RangeError);
  });
});

describe('formatDuration', () => {
  it('uses the largest even unit', () => {
    assert.strictEqual(formatDuration(120000), '2m');
    assert.strictEqual(formatDuration(1500), '1500ms');
  });

  it('rejects a negative value', () => {
    assert.throws(() => formatDuration(-1), RangeError);
  });
});
