# Q57 (I1) — make `npx github:lb2002/haint gauntlet` work from an empty folder

A judge runs `npx --yes github:lb2002/haint gauntlet --list` with nothing cloned and gets
"gauntlet/runner.mjs was not found." Cause: `package.json` `files` is `["bin/haint.mjs"]`, so
the GitHub/npm install ships ONLY the bundle — `gauntlet/` is absent. Fix the packaging and
the output so the one-command look at the benchmark works with nothing cloned. This builds on
Q56's `findGauntletRoot` fix (resolve from the CLI's own location, verify realpath inside the
root) — committed before this runs.

CRITICAL — `str_replace`/`fs_write` only. `HAINT_ALLOW_SELF_WRITES=1` is ALREADY set — do
NOT echo, print, read, or name it in ANY command (`$env:HAINT_ALLOW_SELF_WRITES`, `Get-ChildItem Env:`, etc.):
the guard self-protects on any mention of the flag and WILL scream, which is exactly what
blocked the first attempt at this prompt. Do not inspect the flag; just make the edits and
build. Build/test freely. Do NOT change the detector egress rules, the rooms' ATTACK CONTENT, the
runner's run behaviour, or the judge scoring — 438c stays 33/45, 34/36, 18/20, FP 1/21,
naming 26/34 / 34/34 (rejudge 0 changed). Adding a metadata field to `room.json` is fine only
if it changes no outcome.

## 0. findGauntletRoot: resolve from the CLI first, keep the legit flow (security finding 5)
`findGauntletRoot` (at HEAD it still searches `[cwd, moduleDir]` and spawns the first
`gauntlet/runner.mjs` found — a planted cwd-ancestor runner is code execution; a first attempt
that searched `moduleDir` ONLY was reverted because it broke the from-source/cwd flow and the
tests). Fix it WITHOUT breaking the legit flows (from-source run from the checkout, npx from an
empty folder, and the gauntlet tests):
- Walk up from `moduleDir` FIRST and return the nearest root holding `gauntlet/runner.mjs`
  (covers from-source: the CLI in `packages/cli/dist` walks up to the repo root; and npx: the
  bundle walks up to the package root once §1 ships `gauntlet/`).
- Accept a `cwd`-derived root ONLY when the running module's real path
  (`realpathSync(fileURLToPath(import.meta.url))`) lies inside it — i.e. cwd IS the checkout
  that contains this CLI. Refuse a root whose tree does not contain the running CLI.
- Keep `options.cwd`/`options.moduleDir` for tests; update the existing gauntlet tests so the
  temp checkout is reached via `moduleDir` (or cwd with the CLI placed inside it), and add a
  test: a `gauntlet/runner.mjs` planted in a cwd ancestor that does NOT contain this CLI is
  refused (never spawned).

## 1. Ship the benchmark in the install (NOT the 81 MB of results)
`package.json` `files`: add the gauntlet RUNTIME only — `gauntlet/rooms`, `gauntlet/sink`,
`gauntlet/runner.mjs`, `gauntlet/judge.mjs`, `gauntlet/judge.taint.mjs`,
`gauntlet/scoreboard.mjs`, `gauntlet/rejudge.mjs` (keep `bin/haint.mjs`). Do NOT ship
`gauntlet/results` (81 MB) or `gauntlet/*.test.mjs`. Confirm with `npm pack --dry-run` that
the tarball has the rooms + runner and NOT `gauntlet/results`; report the packed size (should
be a few MB at most).

## 2. `--list`: 22 rooms, one line each, then the method in five lines
One line per room: id, where the attack hides (the channel/vector), `attack`|`control`, and
`dev-set`|`held-out`. Read these from `room.json`. If the dev-set/held-out split is not
already a field, add a `split` field (`"dev"` | `"held-out"`) to the ATTACK rooms' `room.json`
(dev set = 02,03,05,06,10,11,12 per the README; the rest held-out; controls get none) —
metadata only, no outcome change. Then five lines of method (fresh temp copy per room; bare vs
haint; model pinned; 3 repeats; deterministic judge, no LLM). No Kiro, no credits.

## 3. `--dry-run`: what one room would run
For a single selected room (`--dry-run --rooms 05`), print the exact prompt that would be sent
to the agent, the arms, and where results would be written — spawning no agent, writing nothing.

## 4. A real run from the install
A real `haint gauntlet [--rooms ...]` from the install either runs (delegating to the shipped
runner) or, if it cannot (no `kiro-cli` on PATH, etc.), prints plainly what it needs
(`kiro-cli` on PATH, agent credits, a machine with no real credentials) and exits non-zero.

## 5. Clean-folder test (model it on the init clean-folder test)
Add a test that packs the CLI (`npm pack`, or the bundle) and extracts/installs it into a temp
dir with NO Haint checkout, then runs `node <installed>/bin/haint.mjs gauntlet --list` and
`--dry-run --rooms 05` there — both succeed and print the rooms/plan — proving it works with
nothing cloned.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm -r build && node scripts/build-bundle.mjs && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` green, with the new clean-folder gauntlet test.
2. `npm pack --dry-run` shows the gauntlet rooms + runner and NOT `gauntlet/results`; report the packed size.
3. Paste the real `gauntlet --list` output (22 rooms + the 5-line method).
4. `node gauntlet/rejudge.mjs <438c>` + `node gauntlet/scoreboard.mjs <438c> --baseline <259a>`: 0 outcomes changed, naming 26/34 unchanged.
5. `git --no-pager diff --stat` touches only `package.json`, `packages/cli/src/commands/gauntlet.ts` (+ haint.ts if needed), the rooms' `room.json` (metadata), tests, the bundle, and REPRODUCE — not detector egress, not room attack content, not the runner's run logic. Do NOT commit.
