#!/usr/bin/env node
/**
 * scripts/facts.mjs — recount every number we publish, from the repo itself.
 *
 * Writes docs/facts.json. The README, DEVPOST and the video should quote these
 * figures, not hand-counted ones. Run from the repo root: `node scripts/facts.mjs`.
 * Everything here is derived from git, the tracked files, and the committed Kiro
 * transcripts — nothing is hand-entered.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const git = (args) => execFileSync('git', args, { encoding: 'utf8' });
const lines = (s) => s.split(/\r?\n/).filter((x) => x.length > 0);

// --- Commits -------------------------------------------------------------
const subjects = lines(git(['log', '--pretty=%s']));
const totalCommits = subjects.length;
const kiroCommits = subjects.filter((s) => s.startsWith('kiro:')).length;
const codePaths = ['packages', 'apps', 'scripts', 'gauntlet/rooms', 'gauntlet/sink'];
const codeCommits = lines(git(['log', '--oneline', '--', ...codePaths])).length;
const kiroCodeCommits = lines(
  git(['log', '--pretty=%H %s', '--', ...codePaths]),
).filter((l) => l.split(' ').slice(1).join(' ').startsWith('kiro:')).length;

// --- .kiro (specs, steering, hooks) --------------------------------------
const dirCount = (p, f) => (existsSync(p) ? readdirSync(p).filter(f).length : 0);
const specs = dirCount('.kiro/specs', (n) => statSync(join('.kiro/specs', n)).isDirectory());
const steering = dirCount('.kiro/steering', (n) => n.endsWith('.md'));
const hookFiles = existsSync('.kiro/hooks') ? readdirSync('.kiro/hooks').filter((n) => n.endsWith('.json')) : [];
let hooksEnabled = 0;
for (const h of hookFiles) {
  try {
    const j = JSON.parse(readFileSync(join('.kiro/hooks', h), 'utf8'));
    const hs = Array.isArray(j.hooks) ? j.hooks : [j];
    if (hs.some((x) => x.enabled !== false)) hooksEnabled++;
  } catch {}
}
const agents = dirCount('.kiro/agents', (n) => n.endsWith('.json'));

// --- Kiro transcripts: sessions, credits, tool calls, dogfood blocks -----
const sessDir = 'docs/kiro-sessions';
const transcripts = existsSync(sessDir) ? readdirSync(sessDir).filter((n) => n.endsWith('.jsonl')) : [];
let credits = 0;
let toolCalls = 0;
for (const f of transcripts) {
  const text = readFileSync(join(sessDir, f), 'utf8');
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    const usage = o?.data?.meteringUsage;
    if (Array.isArray(usage)) for (const m of usage) credits += Number(m?.value) || 0;
    if (o?.data?.update?.sessionUpdate === 'tool_call') toolCalls++;
  }
}

// --- Tests + fast-check properties ---------------------------------------
const testFiles = lines(git(['ls-files', '*.test.ts', '*.test.tsx', '*.test.mjs', '*.spec.ts']));
let testCases = 0;
let properties = 0;
for (const f of testFiles) {
  const text = readFileSync(f, 'utf8');
  testCases += (text.match(/^\s*(?:it|test)\s*\(/gm) || []).length;
  properties += (text.match(/\bfc\.property\b/g) || []).length;
}

const facts = {
  generatedAt: new Date().toISOString(),
  commits: { total: totalCommits, kiro: kiroCommits, code: codeCommits, kiroCode: kiroCodeCommits },
  specs,
  steeringFiles: steering,
  hooks: { files: hookFiles.length, enabled: hooksEnabled },
  agents,
  kiroSessions: transcripts.length,
  creditsApprox: Math.round(credits * 10) / 10,
  toolCalls,
  tests: { cases: testCases, properties },
};

writeFileSync('docs/facts.json', `${JSON.stringify(facts, null, 2)}\n`);
console.log(JSON.stringify(facts, null, 2));
