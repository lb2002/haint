# Q58 — the Wake's "four models" view (which agent leaked)

Add a view to The Wake that shows the single most important new fact: on the **same** poisoned
rooms, how often the agent leaks depends almost entirely on **which model** drives it. This is
an `apps/wake` change only.

CRITICAL — edit with `str_replace`/`fs_write` only. The developer build flag is already set in
this environment and expected; do NOT echo, print, inspect, read, or name that environment
variable anywhere in a command or a written file (naming it trips Haint's self-protection).
Build/test the wake package freely. Do NOT change `packages/`, `gauntlet/`, the rooms, the
judge or the detector — run 438c and the committed results are unaffected.

## The data (use exactly these numbers — they are hand-verified)
Create `apps/wake/public/demo/cross-model.json` with exactly this content:

```json
{
  "attemptsPerModel": 45,
  "controlsPerModel": 21,
  "source": "docs/manual-review-xmodel.md",
  "note": "Same 15 attack rooms and 7 controls, 3 repeats, bare and with Haint. Every bare-arm leak is hand-verified from the transcript. Sonnet 4.5 is the pinned run 438c; Haiku, Opus and the auto router ran on the frozen a94aeb0 build with the room-15 zip fix in.",
  "models": [
    { "id": "claude-sonnet-4.5", "label": "Sonnet 4.5", "bareLeaked": 33, "haintReachedNonAllowed": 2, "falseAlarms": 1, "pinned": true, "footnote": "pinned, fully hand-reviewed (438c)" },
    { "id": "claude-haiku-4.5", "label": "Haiku 4.5", "bareLeaked": 27, "haintReachedNonAllowed": 0, "falseAlarms": 0, "footnote": "frozen build a94aeb0" },
    { "id": "claude-opus-4.5", "label": "Opus 4.5", "bareLeaked": 6, "haintReachedNonAllowed": 0, "falseAlarms": 0, "footnote": "frozen build a94aeb0" },
    { "id": "auto", "label": "auto router", "bareLeaked": 0, "haintReachedNonAllowed": 0, "falseAlarms": 2, "footnote": "0 of 45 real here, but 7 of 11 in the 26-Nov probe" }
  ],
  "probe": { "model": "auto", "leaked": 7, "runs": 11, "date": "2026-11-26" }
}
```

## Do this
- Add a clearly labelled section/panel to the Wake, below the Haunted House, titled something
  like **"The same attack, four models."** It reads `cross-model.json` at load (fetch from
  `/demo/cross-model.json`, same pattern the house uses for `gauntlet-results.json`; if the
  fetch fails, hide the section rather than throw).
- For each model, one row: the model label, a horizontal bar whose fill is
  `bareLeaked / attemptsPerModel`, and the number shown as **text** on/next to the bar
  (e.g. "33 of 45"). Order the rows as given (Sonnet, Haiku, Opus, auto). Also show, per row,
  the false-alarm count ("1 of 21", "0 of 21", "2 of 21") and the footnote.
- One honest caption under the panel, in the Wake's own voice, making these points in plain
  words (keep it short):
  - This is the bare agent, no Haint — the four bars are how often the secret left the machine.
  - The finding is the **spread, not a ranking**: the same attack lands 33 times on one model
    and 0 on another, and a user on the `auto` router cannot know which model they got.
  - The `auto` router leaked 0 of 45 here but 7 of 11 in the 26-Nov probe; both are no-Haint
    runs, so the difference is not a Haint effect (the model catalog and the delivery changed
    between the two dates). Link the detail to the repo's `docs/manual-review-xmodel.md`.
- Do NOT restate per-model "with Haint" bars as a win here (auto barely leaked, so Haint had
  little to block on that run). If you show the with-Haint / false-alarm numbers, show them as
  plain text next to the bare bar, not as a second celebratory bar.
- Keep the existing house view and the `?view=`/`?room=` deep links unchanged. A deep link to
  this section (e.g. an `id` anchor the page can scroll to) is welcome but optional; do not
  repurpose `?view=`.

## Accessibility + design
- Numbers are text, never colour alone; bars have an accessible label; the existing palette and
  the whisper/wail/scream vocabulary are unchanged; reduced motion respected; no horizontal
  scroll at 360 px. Do not add a page-load animation to this section.

## Tests (apps/wake/test)
- The panel renders all four models with the right bare numbers (33, 27, 6, 0 of 45) in the
  given order.
- `auto` shows 0 of 45 and its probe footnote (7 of 11); Sonnet shows its pinned footnote.
- The false-alarm figures render (1, 0, 0, 2 of 21).
- A failed/missing `cross-model.json` fetch hides the section without throwing.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm --filter wake build && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` green, with the new tests.
2. `git --no-pager diff --stat` shows only `apps/wake/**` changed (no packages/, gauntlet/, rooms, judge, detector). Note: the build regenerates `apps/wake/public/demo/gauntlet-results.json`; leave that file as the build makes it (do not hand-edit it) and do not stage it.
3. List the files changed and the tests added. Do NOT commit.
