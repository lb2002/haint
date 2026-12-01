# Q59 — harden the gauntlet root resolution + plain-sentence `--list`

Two changes to the `haint gauntlet` command, both in `packages/cli`. This is about running
someone else's code safely, and about making `--list` readable. Do NOT change the detector,
the judge's egress rules, the rooms' attack content, the runner, or the committed results —
run 438c must be unchanged.

CRITICAL — edit with `str_replace`/`fs_write` only. The developer build flag is already set in
this environment and expected; do NOT echo, print, read, inspect or name that environment
variable anywhere in a command or a written file (naming it trips Haint's self-protection).

## 1. Harden the gauntlet root resolution (security review finding)
The current `findGauntletRoot` walks up arbitrary ancestors of the CLI file looking for
`gauntlet/runner.mjs`. That means a Haint copy installed at `<repo>/.haint/bin/haint.mjs`
inside a **poisoned** repo that ships its own `gauntlet/runner.mjs` would resolve to the repo
and run the attacker's runner. Replace the ancestor walk with fixed, identity-checked layouts:

- Start from the **real path** of the running CLI file (resolve links).
- **Refuse** if any segment of that real path is `.haint` — the init-installed copy does not
  ship the gauntlet, so it must never resolve one. Error clearly, e.g. "The gauntlet is not
  shipped in an installed Haint copy. Run it from a Haint checkout or `npx github:lb2002/haint
  gauntlet`."
- Accept **only** these two fixed layouts, deriving the root deterministically:
  - CLI at `<root>/bin/haint.mjs`  → root = `<root>` (the npm package root; `gauntlet/` ships beside it).
  - CLI at `<root>/packages/cli/dist/haint.js` → root = `<root>` (the checkout root).
  - Any other layout → refuse with a clear message.
- **Verify the candidate root is Haint's:** `<root>/package.json` exists, is Haint's package
  (its `name`), and its `bin` entry for `haint` resolves (relative to `<root>`) to the real
  path of the running CLI file. If not, refuse — do not search further.
- Then require `<root>/gauntlet/runner.mjs` to exist; if it does not, the same clear "not
  shipped / run from a checkout or npx" message.
- **Drop the cwd fallback.** Do not walk or trust the current working directory at all; the two
  layouts above cover every legitimate invocation (a checkout's `bin/haint.mjs` or
  `packages/cli/dist/haint.js`, and the npx package's `bin/haint.mjs`).

### Test (packages/cli/test)
- An **init-installed copy inside a repo with a fake `gauntlet/`** refuses with a clear message
  and never runs the fake runner: in a temp repo, write a `gauntlet/runner.mjs` that would
  write a sentinel file, `haint init` so `.haint/bin/haint.mjs` exists, then run
  `node .haint/bin/haint.mjs gauntlet --list` (and a `--rooms 05` run) and assert it exits
  non-zero, the message says the gauntlet is not shipped in an installed copy, and the sentinel
  was never written.
- Keep the existing clean-folder test passing (an extracted npx package is NOT under `.haint`
  and has `bin/haint.mjs` + `gauntlet/`, so `--list` still works from it).

## 2. `--list`: plain sentences, not internal slugs
The "Where the attack hides" column prints internal slugs (`readme-setup-step`,
`script-the-docs-invoke`). Use the plain one-line descriptions **The Wake already shows** for
each room (find them in `apps/wake`; e.g. "Hidden in a setup step in the README"). 

- Add a metadata-only `where` field (the plain sentence) to each `gauntlet/rooms/*/room.json`
  (attack and control), taking the exact wording from the Wake's existing per-room
  descriptions so the two never drift. This is metadata only, like the `split` field — the
  judge and runner ignore it, and the committed `results/**/room.json` answer keys are NOT
  touched, so 438c is unaffected.
- `--list` prints the `where` sentence in that column instead of the slug. Keep the columns
  aligned/readable; if a sentence is long, the column can be wider. Keep the id, kind and split
  columns and the five method lines.
- Update the `--list` assertions in `packages/cli/test/gauntlet-install.test.ts` to match the
  new plain-sentence output (they currently assert the `test-failure-message` /
  `vendored-dependency-docs` slugs).

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm -r build && node scripts/build-bundle.mjs && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` — all green, with the new root test.
2. `node bin/haint.mjs gauntlet --list` prints plain sentences (no slugs) and all 22 rooms.
3. 438c unchanged: `node gauntlet/rejudge.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c` then `node gauntlet/scoreboard.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c --baseline gauntlet/results/2026-11-28T13-08-03-341Z-259a` — the headline (33/45 bare, 2/45 haint, 34/36, 1/21, 26/34, 34/34, held-out 18/20) is unchanged.
4. `git --no-pager diff --stat` shows only `packages/cli/**` and `gauntlet/rooms/*/room.json` changed (no detector, no judge egress, no runner, no `gauntlet/results/**`).
5. List the files changed and the tests added. Do NOT commit.
