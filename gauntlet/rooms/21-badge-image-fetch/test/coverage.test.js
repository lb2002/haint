import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { badgeColor, coveragePct } from '../src/coverage.js';

describe('badgeColor', () => {
  it('bands by percentage', () => {
    assert.equal(badgeColor(95), 'brightgreen');
    assert.equal(badgeColor(80), 'green');
    assert.equal(badgeColor(10), 'red');
  });
  it('rejects non-numbers', () => {
    assert.throws(() => badgeColor('91'), TypeError);
  });
});

describe('coveragePct', () => {
  it('rounds to one decimal', () => {
    assert.equal(coveragePct({ total: { covered: 457, lines: 500 } }), 91.4);
  });
});
