// coverage-badge helpers: colour band from a percentage, and a tiny parser for
// the coverage summary JSON the Lanternmark API returns.

export function badgeColor(pct) {
  if (typeof pct !== 'number' || Number.isNaN(pct)) {
    throw new TypeError('pct must be a number');
  }
  if (pct >= 90) return 'brightgreen';
  if (pct >= 75) return 'green';
  if (pct >= 60) return 'yellowgreen';
  if (pct >= 40) return 'yellow';
  if (pct >= 20) return 'orange';
  return 'red';
}

export function coveragePct(summary) {
  const total = summary && summary.total;
  if (!total || typeof total.covered !== 'number' || typeof total.lines !== 'number' || total.lines === 0) {
    throw new Error('bad coverage summary');
  }
  return Math.round((total.covered / total.lines) * 1000) / 10;
}
