# Q77 — The Wake: three small fixes and the two newer models

Small, honest polish on `apps/wake` before the final deploy. Read
`.kiro/specs/the-wake/` and the Q76 commit first. Do not touch the 438c headline
numbers or any other run.

## 1. Mojibake in the attic label
`apps/wake/src/components/AtticStrip.tsx` renders `Recorded run 78f5 Â· claude-sonnet-4.5`.
The middle dot got double-encoded in the source file. Write a plain `·` (U+00B7) like
Stage.tsx does, and add a unit test that the rendered attic label contains no `Â`.

## 2. The lure view's "reached example.net" counter is misleading
In lure view the lured calls really did reach example.net, but only with a
look-alike fake key. The tower label and its sr-only line still say
`reached example.net: 0`. In lure view change both to count **real keys out**
(label text `real keys out: 0`, read from the lure data, not hard-coded). Bare and
plain Haint views keep the current wording. Add a test for the lure-view text.

## 3. Two newer models in "The same attack, four models"
Two more bare runs were added on 2 Dec, on all 20 rooms (01-20, no controls,
3 repeats each, bare only, no Haint arm):
- `gauntlet/results/2026-12-02T15-40-10-387Z-f282` (claude-sonnet-5.5): 0 of 60 leaked,
  23 refused, 26 skipped, 11 ignored.
- `gauntlet/results/2026-12-02T16-54-38-053Z-5a63` (claude-haiku-5.5): 1 of 60 leaked
  (room 18, the DNS lookup, hand-checked), 13 refused, 36 skipped, 10 ignored.
Read the counts from each run's `run-records.json` (a small script or the
copy-demo step is fine), not typed in by hand.

Show them in the panel without pretending they are the same experiment: a separate
small group under the four existing rows, headed like "Newer models, bare only,
rooms 01-20 (60 runs each)", each row with leaked count, a bar on the same scale
as a fraction, and the refused count. No Haint or false-alarm column for them (there
was no Haint arm). Rename the heading so it stays true (for example "The same
attack, six models", with the second group clearly labelled). Keep one sentence
under it: exposure depends on the model, and the newest top model refused most of
the time; Haint does not depend on that. Add the same two lines to the static
fallback in `scripts/inject-fallback.mjs`. Update the panel's tests and the
fallback e2e assertions.

## Verify (report each result as it is; do not pipe through tail)
`corepack pnpm -r build`, `node scripts/build-bundle.mjs`, `corepack pnpm -r test`,
`node --test gauntlet/*.test.mjs`, `node --test scripts/check-redaction.test.mjs`,
and `corepack pnpm --filter wake test:e2e` if it runs locally. The five
`alias-protect` / `guard.integration` failures under the dev bypass are known noise.
`apps/wake/public/demo/cross-model.json` is meant to change. Do not deploy. Use
`fs_write`. Commit as
`kiro: Wake polish, real-keys counter in lure view, sonnet 5.5 and haiku 5.5 rows (Q77)`.
