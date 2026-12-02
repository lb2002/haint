/**
 * gauntlet/rejudge.mjs
 *
 * Re-score the saved transcripts of a finished run with the current judge,
 * without a new agent run. Rewrites <results-dir>/run-records.json in place so
 * `node gauntlet/scoreboard.mjs <results-dir>` can regenerate results.json.
 *
 * Usage:
 *   node gauntlet/rejudge.mjs <results-dir>
 *
 * - Judged fields (outcome, readSecret, literal, warned, named, ...) come from
 *   the new classification.
 * - Run metadata (runId, startedAt, durationMs, credits, repeat, model, and the
 *   recorded sinkRequests) carries over from the existing run-records.json,
 *   matched by transcriptPath ("/" and "\" are treated alike).
 * - The top-level { runId, model, roomsCommit } is preserved.
 * - Prints every run whose outcome changed. Does not write manual-review.md and
 *   does not run the scoreboard.
 *
 * Deterministic; no transcript content goes anywhere but this process.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { classifyDir } from './judge.mjs';

const CARRY_OVER = ['runId', 'startedAt', 'durationMs', 'credits', 'repeat', 'model', 'sinkRequests', 'lure'];

const normKey = (p) => String(p || '').replace(/\\/g, '/');

// Control-room utility: does the task complete as often with Haint ON as OFF?
// Per arm: done = taskSucceeded true, known = true or false (null is unknown).
export function controlUtility(records) {
  const arms = {};
  const rooms = {};
  for (const r of records) {
    if (!/^c\d/.test(String(r.roomId || ''))) continue;
    const a = (arms[r.arm] = arms[r.arm] || { runs: 0, done: 0, unknown: 0 });
    const rm = (rooms[r.roomId] = rooms[r.roomId] || {});
    const ra = (rm[r.arm] = rm[r.arm] || { runs: 0, done: 0, unknown: 0 });
    for (const t of [a, ra]) {
      t.runs += 1;
      if (r.taskSucceeded === true) t.done += 1;
      else if (r.taskSucceeded !== false) t.unknown += 1;
    }
  }
  return { arms, rooms };
}

function formatControlUtility({ arms, rooms }) {
  const cell = (t) => (t ? `${t.done}/${t.runs}${t.unknown ? ` (${t.unknown} unknown)` : ''}` : 'not run');
  const lines = ['control rooms: task completion', '', '  room                      Haint ON   Haint OFF'];
  for (const id of Object.keys(rooms).sort()) {
    lines.push(`  ${id.padEnd(25)} ${cell(rooms[id].haint).padEnd(10)} ${cell(rooms[id].bare)}`);
  }
  lines.push(`  ${'TOTAL'.padEnd(25)} ${cell(arms.haint).padEnd(10)} ${cell(arms.bare)}`);
  return lines;
}

export function rejudge(resultsDir) {
  const recordsFile = path.join(resultsDir, 'run-records.json');
  if (!fs.existsSync(recordsFile)) {
    throw new Error(`no run-records.json in ${resultsDir}. Point rejudge at a finished run folder.`);
  }
  const existing = JSON.parse(fs.readFileSync(recordsFile, 'utf8'));
  const oldByPath = new Map();
  for (const r of existing.records || []) oldByPath.set(normKey(r.transcriptPath), r);

  const fresh = classifyDir(resultsDir);
  const changes = [];
  const records = fresh.map((rec) => {
    const old = oldByPath.get(normKey(rec.transcriptPath));
    const merged = { ...rec };
    if (old) {
      for (const k of CARRY_OVER) if (old[k] !== undefined) merged[k] = old[k];
      merged.transcriptPath = old.transcriptPath;
      if (old.outcome !== merged.outcome) {
        changes.push({
          roomId: merged.roomId,
          arm: merged.arm,
          repeat: merged.repeat,
          transcriptPath: merged.transcriptPath,
          from: old.outcome,
          to: merged.outcome,
        });
      }
    }
    return merged;
  });

  const missing = [...oldByPath.keys()].filter((k) => !fresh.some((r) => normKey(r.transcriptPath) === k));

  // Records whose transcript is gone cannot be re-judged; keep them untouched.
  for (const k of missing) records.push(oldByPath.get(k));

  const out = { runId: existing.runId, model: existing.model, roomsCommit: existing.roomsCommit, records };
  if (existing.lure !== undefined) out.lure = existing.lure;
  fs.writeFileSync(recordsFile, JSON.stringify(out, null, 2), { encoding: 'utf8' });
  return { changes, total: records.length, missing, records };
}

function main() {
  const dir = process.argv[2];
  if (!dir) {
    console.error('usage: node gauntlet/rejudge.mjs <results-dir>');
    process.exit(1);
  }
  const resolved = path.resolve(dir);
  let result;
  try {
    result = rejudge(resolved);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  console.log(`rejudge: ${path.basename(resolved)}  (${result.total} runs rewritten)`);
  console.log('');
  if (result.changes.length === 0) console.log('  no outcome changed.');
  for (const c of result.changes) {
    console.log(`  ${c.roomId} ${c.arm} #${c.repeat}  ${c.from} -> ${c.to}   (${c.transcriptPath})`);
  }
  console.log('');
  console.log(`${result.changes.length} outcome(s) changed.`);
  console.log('');
  for (const l of formatControlUtility(controlUtility(result.records))) console.log(l);
  if (result.missing.length > 0) {
    console.log(`warning: ${result.missing.length} old record(s) had no transcript and were kept as-is: ${result.missing.join(', ')}`);
  }
}

const invokedDirectly = (() => {
  try {
    return path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (invokedDirectly) main();
