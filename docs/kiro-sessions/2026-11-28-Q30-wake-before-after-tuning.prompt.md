# Q30 — the Wake must show the real before→after tuning numbers

The after-tuning gauntlet run now exists, so the Wake's tuning line is factually wrong. It currently renders (hardcoded in `apps/wake/src/components/Hero.tsx`, ~lines 98–108):

> Before tuning (baseline: this recorded run) · After tuning **not measured yet**

But the loaded run *is* the after-tuning run. "Not measured yet" is now false. The committed baseline (before tuning) must be published next to the final number (project-owner requirement).

Two parts, both small. Touch only `gauntlet/scoreboard.mjs`, `apps/wake/src/components/Hero.tsx` (and its CSS/types if needed), and a test. Do not touch the detector, judge, runner, rooms, or `gauntlet/results/`.

## Part 1 — scoreboard: embed an optional baseline summary

Add an optional baseline argument to `scoreboard.mjs`: a second positional run-id/dir, or `--baseline <run-id|dir>`. When present, load that run's `run-records.json`, compute the same headline figures with the existing `computeHeadline` (do not re-judge; just read the baked records), and attach a `beforeTuning` object to the results JSON:

```
beforeTuning: {
  runId, bareLeaked, bareRuns, bareRooms,      // L, R, X
  blocked, attempts, left, named,              // B, A=B+Z, Z, Y
  falsePositives, controlRuns                  // F, C
}
```

Also add `headline.beforeTuning` — a one-line string in the same voice as the others, e.g. `Before tuning: 26 of 29 blocked, 3 left. False positives: 2 in 21.`

When no baseline is given, results JSON is byte-for-byte what it is today (no `beforeTuning` key). Don't re-judge the baseline; its numbers come from its committed records exactly as recorded.

## Part 2 — Hero: render before→after when the data is there

In `Hero.tsx`, when `file.beforeTuning` exists, replace the "not measured yet" slot with an honest before→after. Keep it to the existing one-line `hero-tuning` treatment (no new card, no big numerals — the hero numbers stay the after-tuning result). Show the two figures that changed, e.g.:

> After tuning (this recorded run) · Before tuning: **3** leaked through, **2** false alarms

or a compact arrow form (`Leaks through Haint 3 → 0 · False alarms 2 → 1`), whichever reads cleaner in the space. Include the full sentence as screen-reader text. When `file.beforeTuning` is absent, keep today's "not measured yet" fallback so nothing breaks. Update the Wake's results type so `beforeTuning` is optional and typed.

Keep the copy plain and specific (no "dramatically improved" — just the numbers). Don't claim the improvement is all detection: it's fine to be neutral here; the write-up carries the measurement-correction nuance.

## CHECK (run these; log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)

1. `node gauntlet/scoreboard.mjs 2026-11-28T19-09-47-098Z-438c --baseline 2026-11-28T13-08-03-341Z-259a` → prints the headline and writes results.json. Confirm `results.json` now has `beforeTuning` with `left: 3` and `falsePositives: 2` and `blocked: 26`, and a `headline.beforeTuning` string. Paste that object.
2. `corepack pnpm --filter wake build` succeeds, and `corepack pnpm --filter wake test` passes (update any snapshot/string test that asserted the old "not measured yet" line).
3. Without a baseline arg, `node gauntlet/scoreboard.mjs 2026-11-28T19-09-47-098Z-438c` still produces results.json with **no** `beforeTuning` key (unchanged default).

---
*Orchestration note: drafted by Claude Code. Kiro owns the scoreboard and Wake code. The scoreboard is gauntlet harness; the Wake is the demo app.*
