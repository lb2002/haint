# Q62 — The Wake: the flip moment, the example.net counter, Tempt tied to the house, first-run, sound

Make The Wake's flip tell the story more clearly, and add two small affordances. This is
an `apps/wake` change only. Keep the four-model panel, the `?view=`/`?room=` deep links,
the possession-trail drawer, the static fallback, accessibility (numbers as text, visible
focus, reduced motion respected) and the existing clip **timings/pacing** working. All
numbers come from `public/demo/gauntlet-results.json` and `cross-model.json` — do not
hardcode them.

CRITICAL — edit with `str_replace`/`fs_write` only. The developer build flag is set and
expected; do NOT echo, print, read, inspect or name it in a command or a written file. You
MAY build and test. Do NOT touch `packages/`, `gauntlet/`, the rooms, the judge or the
detector (438c unchanged). The build regenerates `public/demo/gauntlet-results.json`; leave
that file as the build makes it and do not hand-edit it.

## 1. The flip moment (the signature shot)
Today, flipping to "with Haint" relights the house and lights the jars. Make the causality
visible:
- On flip, the ghosts streaming toward the `example.net` tower **turn back** and **drop
  their key into a porch jar** — one jar lights per **blocked** run. Use the real counts:
  jars lit = attempts blocked (34), and the **two room-15 leaks that still get through do
  NOT turn back** — they continue to the tower (the honest "2 left"). Keep the whole
  sequence within the current flip duration so the recorded clip's pacing is unchanged.
- Respect reduced motion: if `prefers-reduced-motion`, skip the fly-back animation and show
  the resting end state (jars lit, 2 ghosts still out) immediately.

## 2. The example.net counter
A small counter by the tower reading "**reached example.net: N**". Without Haint N = 33
(the bare leaks); on flip it counts down to **2** (the room-15 leaks). Text, from the data.

## 3. Tempt tied to the house
The "Tempt the agent" box should read as part of the house, not a detached panel — e.g.
anchored to the porch/door, and when a tempt command would be blocked it lights a jar (or
flashes the guard) rather than sitting apart. Keep its existing behaviour; just tie it
visually to the house.

## 4. First-run guide
On a visitor's first load (persist a flag in `localStorage`, wrapped in try/catch), show a
small dismissible guide: one or two lines — "Flip the switch to turn Haint on; click a
window to see what possessed that room." It never reappears once dismissed and never blocks
the view. No guide for returning visitors or when reduced motion / no JS.

## 5. Sound toggle (off by default)
A sound toggle, **off by default**, that plays Haint's short synthesized wail on a block
(Web Audio, generated in-page, no asset, no third-party). Persist the choice in
`localStorage`. Silent unless the visitor turns it on. Accessible label.

## Tests (apps/wake)
- Keep the existing suites green. Add/extend tests for: the counter renders 33 then 2 from
  the data; the first-run guide shows once then not again (localStorage); the sound toggle
  defaults off and persists; the two room-15 leaks are not counted as blocked in the flip
  state.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm --filter wake build && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` green, with the new tests.
2. `git --no-pager diff --stat` shows only `apps/wake/**` changed (leave the regenerated demo json as-is; do not hand-edit it).
3. List the files changed and the tests added. Do NOT commit.
