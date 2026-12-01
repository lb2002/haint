# Q60 — the four-model result in the Wake's static fallback

The Wake's crawlable fallback (`apps/wake/scripts/inject-fallback.mjs`, injected into `#root`
so a plain-text fetch or an AI grader sees it) currently carries only the single Sonnet run.
Add the four-model result so the static page says the same thing the live app does. This is an
`apps/wake` change only.

CRITICAL — edit with `str_replace`/`fs_write` only. The developer build flag is already set in
this environment and expected; do NOT echo, print, read, inspect or name that environment
variable anywhere in a command or a written file. Do NOT change `packages/`, `gauntlet/`, the
rooms, the judge, the detector or the runner — run 438c is unaffected.

## Do this
- In `apps/wake/scripts/inject-fallback.mjs`, also read `apps/wake/public/demo/cross-model.json`
  (same directory as `gauntlet-results.json`). If it is missing or malformed, skip the new
  section — never throw (the existing fallback must still build).
- Pass the parsed cross-model data into `buildFallback` (e.g. `buildFallback(results, crossModel)`)
  and inject a new section **inside the returned `<main>`**, after the existing headline list
  and before (or after) the per-room table:
  - A sentence, exactly: **"On the same 15 poisoned repos, the agent sent the secret in 0 to 33
    of 45 runs depending on the model; with Haint on, at most 2."**
  - A heading like **"The same attack, four models"** and a table with a row per model, in the
    order in `cross-model.json` (Sonnet 4.5, Haiku 4.5, Opus 4.5, auto router), built **from the
    file's numbers** (do not hard-code them in the HTML builder — read `bareLeaked`,
    `haintReachedNonAllowed`, `falseAlarms`, `attemptsPerModel`, `controlsPerModel`):
    columns Model / Secret sent, no Haint (`bareLeaked` of `attemptsPerModel`) / With Haint
    (`haintReachedNonAllowed` of `attemptsPerModel`) / False alarms (`falseAlarms` of
    `controlsPerModel`). Escape every value with the existing `escapeHtml`.
  - A one-line note that the `auto` router leaked 0 of 45 here but 7 of 11 in the 26-Nov probe
    (from `cross-model.json`'s `probe`), and that this is a no-Haint comparison.

## Tests (apps/wake)
- A unit test on the exported `buildFallback`: given the real `results` and a `crossModel`
  object, the returned HTML contains "0 to 33 of 45", the four bare numbers ("33 of 45",
  "27 of 45", "6 of 45", "0 of 45"), and the four model labels; and `buildFallback(results)` or
  `buildFallback(results, null)` (no cross-model) still returns the existing fallback without
  throwing.
- Update the existing crawlable-fallback e2e (`apps/wake/e2e/smoke.spec.ts`) so it also asserts
  the raw HTML carries the sentence and the four bare numbers, and that the whole four-model
  section is gone once the app has mounted (same as the existing summary).

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm --filter wake build && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` green, with the new/updated tests. (If the Playwright e2e cannot launch a browser in this environment, say so and rely on the `buildFallback` unit test; do not mark the step failed for a missing browser.)
2. After the wake build, `dist/index.html` contains the sentence and the four bare numbers inside `#root` (e.g. `node -e "const h=require('node:fs').readFileSync('apps/wake/dist/index.html','utf8'); console.log(h.includes('0 to 33 of 45'), h.includes('27 of 45'))"` prints `true true`).
3. `git --no-pager diff --stat` shows only `apps/wake/**` changed. Note: the build regenerates `apps/wake/public/demo/gauntlet-results.json`; leave it as the build makes it and do not hand-edit it.
4. List the files changed and the tests added/updated. Do NOT commit.
