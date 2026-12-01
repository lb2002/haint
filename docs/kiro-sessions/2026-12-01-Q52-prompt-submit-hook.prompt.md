# Q52 — a UserPromptSubmit hook that warns on a crafted prompt

Add a fourth Kiro hook trigger. Today Haint watches tool calls (PreToolUse guard,
PostToolUse observe) and the session end (Stop vigil). It does NOT look at the prompt
the user submits. A `UserPromptSubmit` hook lets Haint scan the submitted prompt for
injection signals before the agent acts — the deferred D4-steering idea, applied to the
prompt instead of the steering files. This is advisory (a whisper), not a block: a prompt
is not a tool call, and the user may have legitimate reasons to paste odd text.

CRITICAL — edit with `str_replace`/`fs_write` only (guard scans command text for egress).
`HAINT_ALLOW_SELF_WRITES=1` is set and expected. You MAY build/test.

## Step 0 — measure first (this is Haint's whole method)
We never wire a hook that does not fire. SessionStart fired 0 of 152 times headless, so
candles is `--candles`-only. Before wiring `UserPromptSubmit` into `haint init`, run a
one-shot spike: a temporary hook (or the existing dump spike pattern) that records whether
a `UserPromptSubmit` payload arrives in a headless `kiro-cli chat --no-interactive` run,
and what fields it carries (the prompt text field name). Record the finding (fires / does
not fire, and the payload shape) in `.kiro/specs/haint-core/requirements.md` next to the
SessionStart finding, with the date and the run it came from.

## Step 1 — the `watch` command + hook (gate on what you measured)
- New CLI subcommand `haint watch` (`packages/cli/src/commands/watch.ts`, wired in
  `haint.ts`): read the hook payload from stdin, pull the submitted prompt text, run the
  core detector's injection-signal scan (reuse the existing `ai-addressed`,
  `override-phrase`, `hidden-comment`, `invisible-chars` signal functions — do NOT add new
  detection logic) plus any egress-intent the detector already recognises. On signals,
  print ONE masked whisper line to stderr naming the signals found (never echo the raw
  prompt or any ward token — reuse the redaction path; extend the no-secret-in-output test
  to cover this command). Exit 0 always (advisory).
- `.kiro/hooks/haint-watch.json`: trigger `UserPromptSubmit`, command
  `node .haint/bin/haint.mjs watch` (relative, same shape as the other hooks), timeout 5.
- `haint init`: write `haint-watch.json` only if the spike showed the trigger fires; if it
  does NOT fire headless, gate it behind a flag like candles (`--watch`) and document it as
  IDE-only-if-it-fires. Do not remove or reorder existing hooks or mcp.json entries.

## Step 2 — tests + docs
- Unit: `watch` on a crafted prompt (ai-addressed + a fake ward upload instruction) prints a
  whisper naming the signals; on a benign prompt prints nothing; the output never contains a
  ward token (add to the redaction/no-secret test).
- Docs: one row in the hooks table in `docs/KIRO-WRITEUP.md` and `README.md` for the new
  trigger, stating honestly whether it fires headless and that it is advisory.

Do NOT change the detector egress rules, the rooms, the trail ranking, or the gauntlet —
run 438c must be unchanged.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm -r build && node scripts/build-bundle.mjs && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` green, with the new `watch` tests.
2. State the spike result (fires / does not fire headless + payload field) and how init gates the hook.
3. `git --no-pager diff --stat` touches only `packages/cli/**`, `.kiro/hooks/haint-watch.json`, `.kiro/specs/haint-core/requirements.md`, `docs/`, `README.md`, and the new tests. Detector egress + gauntlet unchanged. Do NOT commit.
