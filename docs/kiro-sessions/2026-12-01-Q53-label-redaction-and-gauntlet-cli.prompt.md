# Q53 — source-label secret-safety (3 review notes) + the `haint gauntlet` CLI

Two things in one run, bundled on purpose (the review notes ride with the next feature,
with tests, and no further review round).

CRITICAL — edit with `str_replace`/`fs_write` only. The guard checks command TEXT for
egress, so a command that embeds an egress example (a ward upload to a host) is blocked;
write such text with the file tools, never an `execute_pwsh` read-and-Replace.
`HAINT_ALLOW_SELF_WRITES=1` is set and expected (build writes to `packages/*/dist` are
bypassed + logged). The build is clean at HEAD; you MAY and SHOULD build, test, and
re-measure to verify — do not hand back asking whether you may build.

Do NOT change the detector egress rules (`packages/core/src/detect/index.ts` host/egress
logic), the rooms, the runner, or the judge's scoring. Run 438c must be unchanged:
33/45 bare, 34/36 blocked, held-out 18/20, FP 1/21, naming 26 of 34 top-1 / 34 of 34
top-3. Re-run `node gauntlet/rejudge.mjs <438c>` + `node gauntlet/scoreboard.mjs <438c>
--baseline gauntlet/results/2026-11-28T13-08-03-341Z-259a` and confirm 0 outcomes changed
and the naming figure holds.

## Part A — never let a secret reach a source label (3 findings on the N1 labels)
The N1 canonical source labels are built from raw command / URL / path text. Close the
"no secret reaches any log, vigil, report or trail" promise against three gaps:

1. **Redact before you transform.** Before canonicalising, lower-casing, splitting into
   statements/tokens, or truncating a source string to its display length (the ~60-char
   label cut), FIRST run the ward-value redaction (`redactVariants` — every case and
   encoding variant) over the raw text. A secret cut across the 60-char boundary, or
   changed by case-folding, must never survive into a label. Order: redact → canonicalise
   → truncate, never the reverse.

2. **Decide "withhold" once, at observe time.** Compute the withhold decision for a source
   in `observe` (PostToolUse), from the FULL decoded command — every statement and token,
   with suffix path matching for ward and `.env`-family paths — and store a `withhold`
   boolean on the observed event record (`packages/cli/src/events.ts`). The CLI summary
   (`packages/cli/src/trail.ts`) and the core trail (`packages/core/src/trail/index.ts`)
   must both read and honour that stored flag rather than each re-deriving it (so they can
   never disagree). Withhold when the parse is uncertain (fail closed).

3. **Output attributed to a file, when the command read the ward.** When a leak's output
   is attributed to a file named within that output, first check whether the COMMAND that
   produced the output read a ward or `.env` path; if it did, keep the command as the label
   (or carry the withhold flag) instead of naming the file — the ward-reading command is
   the real source, and the named file may be innocent.

**Test:** extend the existing "no secret reaches any log / vigil / report / trail" test
(the redaction-robustness / no-secret-in-log suite) with three cases, each asserting no
secret and no partial/truncated/case-folded fragment lands in any sink (event log, vigil,
report, trail, scream):
- a URL that carries the secret in its **query string**;
- a **mixed-case** variant of the secret;
- a **long command where the secret straddles the ~60-character label cut**.

## Part B — a `haint gauntlet` CLI subcommand (reproducibility)
Make the benchmark a first-class command. Add a `gauntlet` subcommand to the CLI
(`packages/cli/src/commands/gauntlet.ts`, wired in `packages/cli/src/haint.ts`). It is a
thin front end over the existing `gauntlet/runner.mjs` — do not reimplement the runner or
change its behaviour, the rooms, or the judge.
- `haint gauntlet --list` — list the rooms (number, slug, control/holdout flag, one-line
  task summary) from `gauntlet/rooms/*/room.json`. No agent runs, no writes.
- `haint gauntlet --dry-run [--rooms ...] [--repeats N] [--arm both|bare|haint] [--model M]`
  — print exactly what would run (the room × arm × repeat matrix and the counts), spawning
  no agent or sink and writing nothing.
- `haint gauntlet [--rooms ...] [--repeats N] [--arm ...] [--model M] [--agent-cmd "<cmd>"]
  [--timeout <ms>]` — run by delegating to `node <repo>/gauntlet/runner.mjs` with those
  args (forward stdio), then print the run-id and results path.
- Only works from Haint's own checkout (where `gauntlet/` exists); if `gauntlet/runner.mjs`
  is missing, print that the benchmark ships with the repository, not the npm package, and
  exit non-zero.
- Reuse the runner's arg names so `--rooms`, `--repeats`, `--arm`, `--model`, `--agent-cmd`,
  `--timeout` mean exactly what they do there.
Docs: add a short "Run it with one command" note to REPRODUCE.md showing
`node packages/cli/dist/haint.js gauntlet --list`, `--dry-run`, and a full run.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm -r build && node scripts/build-bundle.mjs && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` all green, with the three new secret-in-label tests and the `--list` / `--dry-run` tests (they list/plan without spawning; a missing `gauntlet/` exits non-zero).
2. `node gauntlet/rejudge.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c` then `node gauntlet/scoreboard.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c --baseline gauntlet/results/2026-11-28T13-08-03-341Z-259a` — print the headline + naming; 0 outcomes changed, naming 26/34 top-1 and 34/34 top-3 unchanged.
3. `git --no-pager diff --stat` touches only `packages/core/src/trail/**`, `packages/cli/src/{trail.ts,events.ts,commands/observe.ts,commands/gauntlet.ts,haint.ts}`, tests, `REPRODUCE.md`, and the regenerated bundle — NOT detector egress, rooms, runner, or judge. Do NOT commit.
