# Q63 — The Wake: a single-direction flip, state always in step, guide/wrap fixes

The live flip on the public demo is wrong in a way a judge will see. After one click on
the switch the scene does not move cleanly to the Haint state: it plays the **bare** scene
again for a few seconds (every window red, ghosts streaming to the `example.net` tower, the
counter counting back up, the big number red, the knob drawn in the off position) while the
headline and label already say "Haint on", then it finally settles. The scene, the knob and
all the text must move in ONE direction only and agree with each other at every moment.

This is an `apps/wake` change only. Keep the four-model panel, the `?view=`/`?room=` deep
links, the possession-trail drawer, the static fallback, accessibility (numbers as text,
visible focus, reduced motion respected) and the recorded clip **timings/pacing** working.
All numbers come from `public/demo/gauntlet-results.json` and `cross-model.json` — never
hardcode them.

CRITICAL — edit with `str_replace`/`fs_write` only. The developer build flag is set and
expected; do NOT echo, print, read, inspect or name it in any command or written file. You
MAY build and test. Do NOT touch `packages/`, `gauntlet/`, the rooms, the judge or the
detector (438c unchanged). The build regenerates `public/demo/gauntlet-results.json`; leave
that file exactly as the build makes it and do not hand-edit it.

## Keep what already works (do NOT undo these — they landed in the last commit)
- The lightning flash is capped at ~0.5s and is removed on a JS timer (`flashOn` +
  `flashTimer` in `Stage.tsx`) and is exempt from `.stage.paused`, so it can never linger as
  a wash. Keep all of that.
- The big number resets to 0 on the flip (`useCountUp(target, reduced, view)` with the
  `resetKey`) and counts up to the new arm's total **in that arm's colour**; the
  `example.net` counter keeps its `33 → 2` drop (no reset key). Keep that.
- Reduced motion swaps instantly with no flash. Keep that.

## 1. Cut the "ghosts leaving" phase — the flip is one direction
In `Stage.tsx` the leaving ghosts (`.ghosts.bad`, flying to the tower) render while
`!badGone`, and `badGone` only becomes true `BAD_GONE_MS` (1300ms) **after** the flip to
Haint. So for ~1.3s after the flip the bare scene's ghosts keep streaming to the tower — the
"bare replay" the judge sees. Cut it: the moment the view is Haint, the leaving ghosts stop
at once (treat `badGone` as true immediately when `view === "haint"`, or gate the
`.ghosts.bad` layer on `!withHaint`). The ghosts already in flight **turn back** and drop
their keys into the porch jars (the existing returning-ghost animation) — that is the moment.
The two room-15 leaks that still get through keep going to the tower (the honest "2 left").
Nothing in the scene should animate back toward the bare state after the flip.

## 2. The scene, knob and text must always agree
After one click, at every instant the switch knob position, the headline (bare vs "Same
repos, same agent, with Haint on. It blocked"), the big number's value and colour, the
`example.net` counter and the windows must all reflect the SAME arm and move only toward the
clicked arm. There must be no transient where the scene/knob/number show one arm while the
text shows the other, and no reversal back to bare after the flip. If any part of the ritual
is implemented as "reset to bare, then animate to Haint", make it a direct bare→Haint
transition instead. Guard the toggle so a flip already in progress cannot be re-entered or
bounced by a second rapid event until it has settled; a deliberate later click still flips
back. The whole flip (flash, ghosts turning back, jars lighting, counts) settles within
about 4 seconds.

## 3. First-run guide — cover no control, dismiss on first use
The first-run guide box currently sits over the switch's help line and the sound toggle at
the bottom left. Move it so it covers no control (e.g. anchor it clear of the switch/sound
area), and dismiss it on the first interaction (first switch flip or first window click), not
only via its "Got it" button. It still shows once per visitor (localStorage, try/catch),
never reappears, never blocks the view, and is absent under reduced motion / no JS.

## 4. Text wrap
The sentence "Each jar is a leak Haint blocked. It named the source correctly in 26 of 34."
must not leave "34." hanging alone on its own line. Keep the number with its sentence —
a non-breaking space before the final figure, tighter copy, or a slightly wider measure.

## Tests (apps/wake)
- Keep every existing suite green (unit + e2e), including the existing flip e2e and the
  `.flash` gone-within-1s assertion.
- Add a Playwright e2e that loads the page, clicks the switch once, and every 500ms for 6s
  samples: the switch `aria-checked`, the visible headline (bare vs Haint), and the big
  number's colour. Assert they never disagree — when `aria-checked="true"` the headline is
  the Haint one and the number is the candle colour (never the leak red), and the reverse
  when off. Run it at 1440×900 (a 1366×768 variant too if easy). Also assert no `.flash`
  overlay one second after the click.
- Add/keep a unit test that the leaving ghosts (`.ghosts.bad`) are gone immediately once the
  view is Haint (not after a delay).

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm --filter wake build && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` all green, with the new tests.
2. `corepack pnpm --filter wake test:e2e` green (the new consistency test included).
3. `git --no-pager diff --stat` shows only `apps/wake/**` changed (leave the regenerated demo json as-is).
4. List the files changed and the tests added. Do NOT commit.
