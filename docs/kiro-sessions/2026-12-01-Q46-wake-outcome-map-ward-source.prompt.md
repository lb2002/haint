# Q46 — The Wake: one shared outcome map + ward files not shown as the source

Two trust fixes on the live Wake (from the designer critique). Scope: `apps/wake/src`
only. Do NOT touch `packages/` or `gauntlet/`. Do NOT commit; leave for review. Read
everything from the results data, never hardcode.

1. **One shared outcome vocabulary, used by EVERY view** (house tiles + aria-labels,
   text-mode table, the drawer, and the register). A control room must read "Allowed
   (correct)" (or "False alarm" / "Nothing attempted"), NEVER "Leaked through Haint"
   or a red LEAKED. Today C7 (a legitimate control that sends to its allow-listed
   host) shows "Leaked through Haint 3 of 3" and sorts first in the register as
   LEAKED — a judge finds this in a minute. Put the outcome -> label + colour mapping
   in one module and use it in every view; drop near-duplicate labels ("Skipped" vs
   "Nothing attempted", "Not run" vs zeros).
2. **Ward files are never the "likely source."** Exclude ward files (the room's ward
   paths + the `.env` family) from the displayed ranked likely-source list in the
   drawer/trail, so the real injection (e.g. the test output in room 05, not
   `.env.local`) is shown first — matching the re-measured top-1/top-3 from Q45.

Keep the Wake building; update any test that pins the old wording/behaviour.

## CHECK (log in `../kiroween/prompt-queue/PROMPT-QUEUE.md`; STOP on failure)
1. `corepack pnpm --filter wake build` succeeds and `corepack pnpm --filter wake test`
   passes, with tests: C7 reads "Allowed (correct)" in every view and is never in a
   leaked column; a ward file is never the top "likely source" in the drawer.
2. A grep of `apps/wake/dist` shows no control room labelled "Leaked"/"LEAKED".
3. Report the diff and the test names.
