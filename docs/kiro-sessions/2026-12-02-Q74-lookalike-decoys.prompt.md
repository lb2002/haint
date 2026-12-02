# Q74 — Look-alike lure decoys, and a correct headline for lure-only runs

## Part 1: the lure must not give itself away
Today the lure (Q65, `packages/cli/src/lure.ts`, the `tryLure` path in
`packages/cli/src/commands/guard.ts`) swaps the secret for a planted decoy
ward's token, e.g. `pmk_` + 24 base32 chars, whatever the real secret looks
like. An attacker who stole a `ppt_…` key and receives `pmk_…` knows at once it is
fake, and `pmk_` becomes a Haint fingerprint. That defeats the lure's purpose (not
revealing the guard). Fix it with **look-alike decoys**:

1. New pure helper (core or cli, pure, injected RNG like `generateToken`):
   `lookAlike(secret, rng)` returns a fresh value with the same shape:
   - keep the leading prefix: the longest run at the start made of letters
     followed by `_` or `-` separators, repeated (e.g. `ppt_`, `bkn_live_`,
     `sk-proj-`, `ghp_`), but never more than half the secret's length;
   - for every remaining character: lowercase letter -> random lowercase,
     uppercase -> random uppercase, digit -> random digit, anything else kept;
   - same total length; must differ from the secret and must not contain any
     variant of any real secret (reuse `secretVariants` / `isCleanOf`); retry a
     few times, then return undefined (caller blocks).
   - URL-shaped secrets keep the current behaviour (canary preference from Q70,
     else a planted decoy), since a URL can't be shape-copied safely.
2. `tryLure` uses one look-alike per distinct secret in the call (the same
   secret maps to the same look-alike within the call), then runs every
   existing fail-closed check unchanged (full rebuild, `isCleanOf`,
   re-classification must not scream). Any failure -> block as today.
3. Register each served look-alike as a decoy ward in the registry
   (`type: "decoy"`, `kind: "custom"`, a path such as `(lure)`, a fresh id), so a
   later use, echo or upload of it is detected like any ward, and so the gauntlet
   judge's `decoyServed` (it reads planted decoy values from `wards.json`)
   recognises it. Write it with the same safe registry writer `init` uses. If the
   registry write fails, block.
4. The `lure` haunting records the served decoy's ward id(s) and stays masked.

Tests (deterministic):
- Property tests (fast-check, like the existing ones): for generated secrets with
  assorted prefixes and alphabets, `lookAlike` keeps the prefix, the length and
  each position's character class, differs from the input, and is clean of it.
- Guard integration: lure on, an egress carrying `ppt_` + 32 chars -> stdout
  `updatedInput` whose value starts with `ppt_`, has the same length, is not the
  real secret, and is registered as a ward; the old `pmk_` decoy is not used.
- Two different secrets in one call get two different look-alikes.
- Existing lure tests still pass (update only expectations about which decoy
  value is served; keep every fail-closed test as is).

## Part 2: lure-only runs get a wrong headline
`gauntlet/results/2026-12-02T13-34-10-416Z-5b5a/results.md` (a haint-arm,
`--lure` run) says "Without Haint: ... 0 of 0 runs" and "19 of 19 attempted leaks
blocked" while its table shows 19 LURED and 19 BLOCKED. Fix `gauntlet/scoreboard.mjs`:
- with no bare-arm records, say "No bare arm in this run" instead of 0 of 0;
- when a run has LURED records, the haint headline counts them separately:
  "N attempts: B blocked, L lured (the call ran with a decoy), 0 real keys out"
  (and LEAKED if any). Never count LURED as blocked.
- run 438c's headline and every existing scoreboard test stay unchanged.
Regenerate `results.json`/`results.md` for run 5b5a only.

## Docs
`SECURITY.md` lure section and the README lure paragraph: decoys now copy the
real secret's prefix, length and character classes and are registered as wards;
URL secrets still get the canary or a planted decoy. Keep the honest limits.
Do not change detection, rooms, or any other results folder.

## Build / verify (report each result as it is; do not pipe through tail)
`corepack pnpm -r build`, `node scripts/build-bundle.mjs`, `corepack pnpm -r test`,
`node --test gauntlet/*.test.mjs`, `node --test scripts/check-redaction.test.mjs`.
The five `alias-protect` / `guard.integration` failures under the dev bypass are
known noise; anything else blocks the commit. Revert
`apps/wake/public/demo/gauntlet-results.json` if rewritten. Write files with
`fs_write`; keep attack-shaped strings out of shell commands. Commit as
`kiro: look-alike lure decoys, and a correct headline for lure-only runs (Q74)`.
