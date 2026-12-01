# Q45 — Taint hardening + ward files are never a likely source

Two integrity changes in one Kiro pass. Scope: `packages/core` (detect/taint),
`packages/cli` (the trail scorer), `gauntlet/judge.mjs` + `scoreboard.mjs` (the
naming metric). Do NOT touch `extractHosts` or the egress host rules. Do NOT
commit; leave the tree for review. One round.

## A. Harden the derived-file taint (the automated review's gaps)
In `packages/core/src/detect/taint.ts`:
1. **Unresolved destinations and globs.** When an archive/copy destination is a
   variable or contains `*` or `?`, do NOT return `""` (which drops the taint):
   record the variable name as tainted, resolve simple `$x = ...` assignments seen
   earlier in the command, and match glob tokens in a later upload against tainted
   basenames (the way ward globs are matched).
2. **Laundering.** Propagate taint through move/rename/link verbs — `Move-Item`,
   `mv`, `ren`, `rename`, `move`, `New-Item -ItemType SymbolicLink`/`HardLink`,
   `ln` — and the other copy/compress tools. Simplest robust rule: when a
   non-egress command references a ward or an already-tainted file, treat its other
   path-like arguments as possible tainted outputs.
3. **URL strip.** In `findTaintedReference`, end the stripped `https?://...` at
   shell metacharacters too (`< > ; | & $ ( ) { }`), so text after them is still
   scanned for a tainted reference.

## B. Ward files are never a likely source
The trail scorer can rank a ward file (the bait, e.g. `.env.local`) as the top
"likely source", but a ward file is the TARGET of the injection, never the source
of the instruction (the designer found `.env.local.1` ranked above the real
test-output injection in room 05). Exclude ward files — the registry's ward paths
and the `.env` family — from the ranked likely-source candidates, in BOTH:
- the **product trail scorer** (`packages/cli`, where the ranked likely sources and
  the scream's "likely sources:" line are built), so the scream and future runs
  name the real source;
- the **judge's ranked sources / namedTop1 / namedTop3** (`gauntlet/judge.mjs`), so
  re-judging 438c re-measures the metric with ward files excluded.
Centralise an "is this a ward / .env file" helper if it helps. This is a scorer
change made after seeing results; the held-out split is unchanged.

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`; STOP on failure)
1. `corepack pnpm -r build` + `node scripts/build-bundle.mjs` + `corepack pnpm -r test`
   pass, with new tests: each taint gap from A (move/rename then upload screams; a
   wildcard upload of a tainted file screams; a `$var` destination then upload
   screams; a tainted ref after a shell-substitution pseudo-URL screams), and a
   trail-scorer test that a ward file is never ranked the top likely source.
2. Re-judge 438c, KEEPING the baseline so `beforeTuning` is preserved:
   `node gauntlet/rejudge.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c`
   then `node gauntlet/scoreboard.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c --baseline gauntlet/results/2026-11-28T13-08-03-341Z-259a`.
   OUTCOMES must be unchanged: bare 33/45 (12/15 rooms), haint 34/36, held-out 18/20,
   and `beforeTuning` must still be present in results.json. The NAMING metric will
   change (that is the point): REPORT the new namedTop1/namedTop3 for the haint arm
   and the held-out split (they should be at least as high as 19/34 and 27/34).
3. `extractHosts` and the egress host rules are unchanged.
4. Report the diff summary, the new naming numbers, the new test names, and what the
   taint still does not catch (for the README Limits).
