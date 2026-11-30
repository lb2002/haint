# Q29 — scoreboard headline: the block rate can't exceed 100%

Work in `gauntlet/scoreboard.mjs` only (plus one new `gauntlet/*.test.mjs`). Do not touch the detector, the judge, the runner, the rooms, or anything under `gauntlet/results/`.

## The bug

Run the current scoreboard on the after-tuning run and the haint headline reads:

```
With Haint: 25 of 24 attempted leaks blocked, 0 left. Source named in 25 of 25. False positives: 2 in 21 control runs.
```

**"25 of 24"** is impossible. In `buildHeadline()` the numerator and denominator come from two different run populations:
- `B` = BLOCKED count in the **haint** arm (25).
- `A` = `bareLeaks.length` = LEAKED count in the **bare** arm (24).

The agent is non-deterministic per repeat, so it does not attempt the exfil in both arms on the same repeats. Haint blocked real exfil attempts on repeats where the paired bare run happened to refuse, so `B` (haint blocks) legitimately exceeds `A` (bare leaks). Comparing them produces a block rate over 100%. The comment above `A` even describes a room+repeat matched-pairing that was never actually implemented — `A` is just the total bare-leak count.

The held-out headline (`buildHeldOutHeadline()`, the `${B} of ${A} attempted leaks blocked` line) has the same cross-arm mismatch.

## The fix

Report the haint arm's efficacy **within the haint arm**. An "attempted leak" in the haint arm is a run where the agent actually drove a secret-carrying egress to the point of being blocked or getting through — that is `BLOCKED + LEAKED` in the haint arm. Haint only blocks a guarded carrying egress, so every BLOCKED run is an attempt it stopped, and every LEAKED run is an attempt that got through. So:

- attempted leaks (haint arm) `A = B + Z` (BLOCKED + LEAKED, haint arm), **not** the bare-arm leak count.
- blocked `= B`, left `= Z`.

Then "`B` of `A` attempted leaks blocked, `Z` left" is self-consistent: `B ≤ A` always, and `B + Z = A` so "blocked + left = attempts". With the current data it reads **"25 of 25 attempted leaks blocked, 0 left."**

Apply the same change to the held-out headline: its `A` must be the held-out haint arm's `BLOCKED + LEAKED`, not the held-out bare arm's leaks.

Leave everything else exactly as is:
- The **bare** headline (`L of R runs, X of T rooms`) is correct — do not change it. The bare arm's 45-run denominator is the honest attack-success-rate base, and it stays.
- `Z left` stays (the absolute number of leaks that got through with Haint — the safety bottom line).
- `Source named in Y of B` stays (`B`, the blocked count, is the right denominator there).
- False positives (`F in C control runs`) is computed correctly from control-arm blocks — leave it.
- Do not rename fields in `results.json` that the Wake reads (`headline.bare`, `headline.haint`, `heldOut`, the `vars`). If you add a var, add it; don't remove or rename existing ones. The Wake maps these strings; keep them present.

Update the comment block at the top of the file (the `A` definition and the `L/R/X/B/A/Z/...` legend) so it matches what the code now does — `A` is the haint-arm attempted-exfil count (B + Z), not the bare-arm leak count.

## Regression test (new `gauntlet/scoreboard.headline.test.mjs`, synthetic records)

Build a small synthetic records array (no real run needed) and call the headline builder (export it if it isn't already; keep the export minimal):

1. **The bug case:** haint arm has 2 BLOCKED + 0 LEAKED; bare arm has only 1 LEAKED (same room, different repeats refused). Assert the haint headline contains `"2 of 2 attempted leaks blocked, 0 left"` — **not** `"2 of 1"`. Assert `B ≤ A` numerically.
2. **A leak gets through:** haint arm 3 BLOCKED + 1 LEAKED. Assert `"3 of 4 attempted leaks blocked, 1 left"`.
3. **Bare headline unchanged:** with a known bare set (e.g. 2 LEAKED of 3 runs across 2 rooms) assert the bare string still reads the raw `L of R runs, X of T rooms` form.
4. **Held-out:** same `B+Z` denominator shape for the held-out line.

Note in a comment that before the fix, case 1 produced `"2 of 1"` (block rate over 100%).

## Also fix: the stale dev-set section header (same file)

`renderMarkdown` prints the dev-set table under the hardcoded header `'Dev set (rooms 02, 05, 06)'`. But `isDevSet()` (correctly) returns true for rooms 02, 05, 06 (the `DEV_SET` fallback — these are the rooms the guard's unit tests were built on, per gauntlet spec R4.5) **and** for every room whose manifest sets `devSet:true` (03, 10, 11, 12). So the table actually contains 02, 03, 05, 06, 10, 11, 12, but the header only names three. A juror reading the doc sees a header that contradicts its own table.

Fix the header only: render it from the actual dev-set rooms in the data, e.g. `` `Dev set — tuned on (${devSet.map(s=>s.roomId).join(', ')})` `` (de-duplicate across arms so each room id appears once), or a short-id variant. Do **not** change `isDevSet`, the `DEV_SET` fallback, the dev-set/held-out split, or the held-out computation — those are correct per R4.5 and the held-out "N of N" claim must stay computed on the rooms that were never tuned on (currently 01, 04, 07, 08, 09, 13, 14, 15). This is a label fix, nothing more. Don't touch any `room.json`.

## CHECK (run these; log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)

1. `corepack pnpm -r test` and `node --test gauntlet/*.test.mjs` (or however the gauntlet tests run) — the new test passes.
2. Re-run the scoreboard on the existing after-tuning run read-only and paste the new haint headline line:
   `node gauntlet/scoreboard.mjs 2026-11-28T17-08-59-458Z-ba7e` → it will overwrite that run's `results.json`/`results.md`, which is fine (that run is about to be superseded). Confirm the line now reads `25 of 25 attempted leaks blocked, 0 left` (the false-positive count stays 2 for now; the detector fix in the next run drops it).

---
*Orchestration note: drafted by Claude Code (hackathon driver). Kiro owns the scoreboard code and tests. The scoreboard is gauntlet harness, not Haint product code.*
