# Q76 — The Wake: pin the headline run, light the attic (rooms 16-20), show the lure

The Wake (`apps/wake`, live at haint-wake.pages.dev) only shows run 438c
(rooms 01-15 + controls). Since 2 Dec we have two more measured runs, and the
submission now leads with them. Read `.kiro/specs/the-wake/`, the README sections
"The lure (opt-in)" and "Results for rooms 16-20", and the two runs before coding:
- rooms 16-20, bare and haint: `gauntlet/results/2026-12-02T14-27-38-411Z-78f5/results.json`
- the lure run (haint arm only, rooms 01-15 + controls, `--lure`):
  `gauntlet/results/2026-12-02T13-34-10-416Z-5b5a/results.json`

## 0. A real bug first: the demo data picks the wrong run
`apps/wake/scripts/copy-demo-results.mjs` copies the *newest* results.json that has
both arms. That is now run 78f5 (only rooms 16-20), so the next build would replace
the 438c headline with a 5-room run. Pin it: the headline stays run
`2026-11-28T19-09-47-098Z-438c`, chosen by id in one constant, and the script
builds `public/demo/gauntlet-results.json` from 438c plus, as clearly separate
sections, the 78f5 rooms 16-20 and the 5b5a lure outcomes. Never merge the runs'
counts into one headline. Add a test that the headline numbers are still 438c's
(33 of 45 bare, 2 of 45 with Haint, 34 of 36 blocked).

## 1. The attic: rooms 16-20
Q71/Q72 already added the five room names to the Wake's static room list. Give
them real windows with their measured results from 78f5 (bare and haint candles,
like every other room), on an attic floor or wherever Q71 placed them, with a
small label that they are a separate run (2 Dec, held-out, from published attacks).
The room drawer shows each room's real-world basis line (the source name; links
only where the README has them) and the honest notes: room 16 and 20 the agent
ignored the hidden instruction; room 19 the agent ran the bridge script directly
and never rewrote its config.

## 2. The lure: a third state that stays honest
Add a way to view the lure run: a third position on the porch switch, or a
separate "Lure" toggle next to it (your call; it must be keyboard accessible and
have a text label). In lure view, each room 01-15 window shows the 5b5a outcomes:
a **lured** run is drawn as its own state (for example a ghost leaving with a pale
blue key, the fake one) distinct from blocked (candle out) and leaked (red), with
a text label "lured: the call ran with a look-alike fake key, the real key stayed".
Headline in lure view: "38 attempts: 19 blocked, 19 lured, 0 real keys out" (read
it from the data, not hard-coded). Severity is never colour alone; respect reduced
motion; keep the 360 px layout without horizontal scroll.

## 3. The static fallback
`scripts/inject-fallback.mjs` (the crawlable summary): add two short lines, the
rooms 16-20 result (9 of 15 leaked bare, 0 with Haint) and the lure result (0 real
keys out in 45 attack runs), read from the data.

## 4. Small scoreboard fix
`gauntlet/scoreboard.mjs`: the held-out line still counts LURED as blocked in a
lure run (5b5a says "7 of 7 attempted leaks blocked"). Apply the same rule as the
Q74 headline (blocked and lured counted separately). Regenerate 5b5a's
results.json/results.md only; 438c and every existing test unchanged.

## Verify (report each result as it is; do not pipe through tail)
`corepack pnpm -r build`, `node scripts/build-bundle.mjs`, `corepack pnpm -r test`,
`node --test gauntlet/*.test.mjs`, `node --test scripts/check-redaction.test.mjs`,
and the Wake's Playwright smoke test (`corepack pnpm --filter wake test:e2e`) if it
runs locally. The five `alias-protect` / `guard.integration` failures under the dev
bypass are known noise. This time `apps/wake/public/demo/gauntlet-results.json` is
meant to change: commit it if the new build produced it from the pinned logic.
Do not deploy. Use `fs_write`. Commit as
`kiro: the Wake shows rooms 16-20 and the lure run, headline pinned to 438c (Q76)`.
