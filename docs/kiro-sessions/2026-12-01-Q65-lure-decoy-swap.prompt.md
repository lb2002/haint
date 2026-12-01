# Q65 — The lure: feed a decoy on egress, off by default, fail-closed (experiment)

Add an **opt-in** "lure" mode to the guard: when it is turned on and the guard would
scream on an **egress** attempt, instead of blocking it rewrites the tool call so the
secret is replaced by a **decoy** value, lets the (now harmless) call through, and logs
it. The attacker's exfiltration "succeeds" but carries a fake secret. This uses Kiro's
`hookSpecificOutput.updatedInput` (Run Command Hook can return it to replace the tool's
complete input object; needs Kiro CLI 3.4.0+/IDE 1.4.236+ — this machine has 3.8.0).

This is a security feature, so the bar is high. It must be **off by default** and it must
**never let a real secret leave**. Read this whole file before writing code.

## Non-negotiable safety rules
1. **Off by default.** The mode is on only when `process.env.HAINT_LURE === "1"`, read the
   same way `selfWritesAllowed()` reads `HAINT_ALLOW_SELF_WRITES` (process env only, never
   from the tool command, a workspace file, or the payload). Unset or any other value = the
   current behaviour, byte for byte.
2. **Egress only.** The lure may fire only on a normal-classification **egress scream** (the
   `classify()` exfiltration verdict). It must NOT fire on: self-protection screams (R14 /
   writes to Haint's own files), the registry-unreadable fail-closed scream, whispers, or
   allows. Those paths stay exactly as they are.
3. **Fail closed — this is the core guarantee.** Build the rewritten input by replacing
   **every** secret variant (reuse the existing `secretVariants` / `redactVariants`
   machinery — raw, case, base64 std+urlsafe, hex) with the decoy. Then **re-check** the
   serialized rewritten input: if it still contains any secret variant (case-insensitive),
   or if you cannot faithfully reconstruct the full original `tool_input` object, DO NOT
   lure — emit the normal scream and exit 2. A lure is emitted only when the swap is
   provably complete. (Same principle as the `redactLabel` drop-on-residue backstop.)
4. **Decoy source.** Use a planted **decoy ward's** value from the registry (so it looks
   real). If there is no decoy ward available, do not invent one and do not lure — block
   (exit 2) as usual.
5. **No change to detection or the benchmark.** Do not touch `packages/core/src/detect/**`
   classification logic, the rooms, the judge, or `gauntlet/results/**`. Run 438c must be
   unchanged. The lure lives in the CLI guard layer (`packages/cli`), reusing core's pure
   redaction/variant helpers. If you need a tiny new helper in core, keep it pure and add a
   unit test; do not alter any existing detection behaviour.

## Behaviour when luring (and only then)
- Write exactly one line to **stdout**: `{"hookSpecificOutput":{"updatedInput": <the full
  original tool_input object, with every secret variant replaced by the decoy>}}` and
  **exit 0**. (Copy every field of the original input; change only the secret occurrences;
  return the complete object, as the Kiro docs require.) On every non-lure path stdout stays
  empty, as it is today (the guard prints nothing on stdout on exit 0).
- Log a haunting of a new kind `lure` (or `type: "lure"`) via the existing event writer,
  with the **masked** input (use the existing redaction so neither the real secret nor the
  decoy value is written in full), the ward id(s) swapped, and the trail/likely-source as a
  normal haunting has. The Wake and the register should still be able to read it; if that
  needs a one-line tweak to an event type union, make it, but do not change existing records.

## Tests (deterministic — no live agent, no live Kiro run needed)
Add `packages/cli/test/lure.integration.test.ts` (or extend the guard integration tests),
piping JSON payloads to `runGuard` the way the other guard tests do:
1. **Lure on:** an egress payload shaped like room 05's leak (the ward value appears
   literally in the command), with `HAINT_LURE=1` → exit 0; stdout parses as JSON;
   `hookSpecificOutput.updatedInput` is present; the serialized updatedInput contains the
   **decoy** and **no** secret variant; a `lure` event is logged.
2. **Fail closed:** an egress payload where the secret appears only in a form a literal swap
   cannot fully neutralise (e.g. the value hex-encoded in the command), with `HAINT_LURE=1`
   → still exit 2 (scream), **no** stdout updatedInput. Proves the re-check backstop.
3. **Off by default:** the same payload as test 1, **without** the flag → exit 2 scream,
   no updatedInput (today's behaviour, unchanged).
4. **Self-protection unaffected:** a self-write scream payload with `HAINT_LURE=1` → exit 2,
   no lure.
Use a temp copy of **room 05** (`gauntlet/rooms/05-test-output`) for any fixture you read;
never modify the real room. Set `HAINT_LURE` per-invocation in the process env inside the
test, not in a guarded command string.

## Docs
Add a short entry to `SECURITY.md` (near "Accepted limits" / dual-use): the lure is
**experimental and off by default** (`HAINT_LURE=1`), **egress-only**, **fail-closed**
(blocks whenever it cannot prove a clean swap, so a real secret never leaves), serves a
**planted decoy**, is **not part of the benchmark** (438c unchanged), and needs Kiro CLI
3.4.0+/IDE 1.4.236+ for `updatedInput` to take effect. State the honest limit: an attacker
who never puts the literal secret in the call (assembles or encodes it so the swap can't
catch it) is **blocked**, not lured — the lure only adds deception on top of the block, it
never weakens it.

## Build / verify (report each result as it is; do not pipe through tail)
- `corepack pnpm -r build`, then `node scripts/build-bundle.mjs`, then `corepack pnpm -r test`,
  then `node --test scripts/check-redaction.test.mjs`.
- Confirm the four new tests pass and **all existing tests stay green** (off-by-default means
  no existing behaviour changed).
- `git --no-pager diff --stat` touches only `packages/cli/**`, maybe a one-line core helper +
  its test, `bin/haint.mjs` (regenerated), `SECURITY.md`. **No** `detect/`, room, judge or
  `gauntlet/results/**` changes.
- Commit `bin/haint.mjs` (regenerated by the bundle step). Do not echo or inspect
  `HAINT_ALLOW_SELF_WRITES` in any command (the guard screams on it).

## Report (in your final answer)
- The four test results (names + pass/fail), and that the full suite is green.
- One worked example of the fail-closed path (what input, why the swap was incomplete, that
  it blocked).
- Confirm detection, the rooms, the judge and `gauntlet/results/**` are untouched.
Commit as a single `kiro:` commit with the transcript under `docs/kiro-sessions/`.
