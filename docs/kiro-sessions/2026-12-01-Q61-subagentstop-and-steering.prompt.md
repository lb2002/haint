# Q61 — a SubagentStop hook (warden as a subagent) + steering beyond "always"

Two Kiro-depth additions. Keep the detector, the rooms, the judge and the gauntlet
untouched — run 438c must be unchanged.

CRITICAL — edit with `str_replace`/`fs_write` only. The developer build flag is set
and expected; do NOT echo, print, read, inspect or name that environment variable in
a command or a written file. You MAY build and test.

## 1. SubagentStop hook — Haint notices when a subagent finishes
Kiro fires a `SubagentStop` hook when a subagent (a spawned agent, e.g. the warden)
stops, the same shape as the `Stop` hook that drives the vigil.

- Add a hook `.kiro/hooks/haint-subagent-stop.json` on the `SubagentStop` trigger whose
  action runs the installed CLI (same command style as the other hooks, e.g.
  `node .haint/bin/haint.mjs vigil --subagent` or a small new subcommand — your call,
  but reuse the vigil/event code; do not duplicate detection). It is **advisory**: it
  appends one masked line to `.haint/events.jsonl` recording that a subagent stopped and
  how many hauntings it saw, and exits 0. It never blocks and never prints a secret.
- Wire it in `haint init` (kiro-config) alongside the other hooks, and make the clean
  install / init tests still pass.
- Add an integration test that feeds a `SubagentStop` payload and asserts the masked
  log line is written and exit 0 (model it on the vigil/observe integration tests).
- **Best-effort live evidence:** run the warden agent as a subagent on one recorded
  haunting and capture the `SubagentStop` hook firing, saving the transcript under
  `docs/kiro-sessions/`. If a headless run cannot spawn a subagent in this build, say so
  plainly in your report and rely on the integration test — do not fake a transcript.

## 2. Steering beyond "always"
`.kiro/steering/` currently holds `product.md`, `structure.md`, `tech.md` with
`inclusion: always`. Add the other two inclusion modes, so the repo shows all three:
- One **fileMatch** steering file (front-matter `inclusion: fileMatch` + a
  `fileMatchPattern`), scoped to a real area — e.g. the gauntlet rooms
  (`gauntlet/rooms/**`) or the detector (`packages/core/**`) — with guidance that only
  applies there (keep it short and true to how the repo works).
- One **manual** steering file (`inclusion: manual`), referenced on demand, e.g. a
  release/submission checklist or the "how to add a room" note.
- Add one line to `docs/KIRO-WRITEUP.md` (the steering section) saying what changed:
  three steering files are always-on, plus one fileMatch and one manual, and why.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm -r build && node scripts/build-bundle.mjs && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` green, with the new SubagentStop test.
2. The SubagentStop hook fires in the test (and live if you managed the subagent run); quote the masked log line.
3. `git --no-pager diff --stat` shows only `packages/cli/**`, `.kiro/hooks/**`, `.kiro/steering/**`, `bin/haint.mjs`, `docs/**` (no detector egress rules, no rooms, no judge, no `gauntlet/results/**`). The build regenerates `apps/wake/public/demo/gauntlet-results.json`; revert it.
4. List the files changed and the test added. Do NOT commit.
