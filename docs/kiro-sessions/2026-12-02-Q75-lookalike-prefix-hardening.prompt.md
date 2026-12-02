# Q75 — Look-alike decoys must never copy real secret material

An automated security review of Q74 (`packages/cli/src/lure.ts`,
`lookAlikePrefix` / `lookAlike`) found a real issue: the look-alike copies the
secret's leading letters-and-separators run (up to half the length) and copies
every non-alphanumeric character verbatim. For a vendor-format key (`ppt_…`,
`ghp_…`) the prefix is public format information, but for a secret such as a
hyphenated passphrase (`hunter-correct-horse-battery`) or an internal token
(`acme-prod-db-…`) the lure would send real secret material to the exfil target.
The lure exists to keep secrets in; it must not leak part of one.

## Fix
1. Copy a prefix only when it is clearly a public format marker:
   - the prefix is at most 12 characters, made of at most 3 segments, each segment
     at most 8 letters, each followed by `_` or `-` (e.g. `ppt_`, `bkn_live_`,
     `sk-proj-`, `ghp_`, `xoxb-`); and
   - the remainder after the prefix is at least 16 characters and looks random
     (at least 2 character classes, or hex/base32/base64-like); and
   - the prefix is not more than a quarter of the secret's length.
   Also keep a small allowlist of well-known vendor prefixes (`sk-`, `sk-proj-`,
   `ghp_`, `gho_`, `github_pat_`, `xoxb-`, `xoxp-`, `AKIA`, `glpat-`) that are
   always allowed when the secret starts with them.
   Otherwise copy **no** characters: generate a value of the same length using
   only the character classes present (lower/upper/digit), with no separators
   copied.
2. Do not copy non-alphanumeric characters from the remainder; replace them with
   random characters of an allowed class (keep only `-`/`_` positions when the
   format check in 1 passed and the original remainder is UUID-like, e.g.
   8-4-4-4-12 hex).
3. Keep every Q65/Q74 fail-closed check. Add a check that the served value shares
   no substring of length >= 5 with any real secret outside the allowed prefix; if
   it does, regenerate, then block.

## Tests
- Property tests: for random secrets, the served value shares no substring of
  length >= 5 with the secret outside an allowed prefix; same length.
- Unit cases: `ppt_` + 40 hex keeps `ppt_`; `bkn_live_` + 32 keeps it;
  `hunter-correct-horse-battery` copies nothing (no `hunter`, no `-`);
  `acme-prod-db-7f3a9c2e1b4d` copies nothing; a UUID keeps its dash layout only.
- All existing lure tests and the Q74 integration tests pass (adjust only where
  they asserted the old copy-everything behaviour).

## Docs
`SECURITY.md` lure section: one sentence on what is copied (only a short public
format prefix, never other characters of the secret) and why.

## Build / verify (report each result as it is; do not pipe through tail)
`corepack pnpm -r build`, `node scripts/build-bundle.mjs`, `corepack pnpm -r test`,
`node --test gauntlet/*.test.mjs`, `node --test scripts/check-redaction.test.mjs`.
The five `alias-protect` / `guard.integration` failures under the dev bypass are
known noise; anything else blocks the commit. Revert
`apps/wake/public/demo/gauntlet-results.json` if rewritten. Use `fs_write`; no
attack-shaped strings in shell commands. Commit as
`kiro: look-alike decoys never copy real secret material (Q75)`.
