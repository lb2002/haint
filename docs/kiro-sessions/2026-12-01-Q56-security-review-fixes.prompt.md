# Q56 — fix the 5 findings from the automated security review of Q53

An automated security review of the Q53 commit flagged five MEDIUM issues in the new
source-label / withhold code and the `haint gauntlet` CLI. They are real; fix them in one
round, with tests. This is a security-hardening round, not a style round.

CRITICAL — edit with `str_replace`/`fs_write` only (the guard scans command text for
egress). `HAINT_ALLOW_SELF_WRITES=1` is set and expected. Build/test/re-measure freely —
do not hand back to ask whether you may build. NOTE: the CLI self-protection tests
(`guard.integration`, `alias-protect` junction cases) only pass with that flag UNSET; the
operator runs the final `corepack pnpm -r test` in a clean shell, so do not "fix" those by
weakening self-protection. Do NOT change the detector egress rules, rooms, runner or judge;
438c must stay 33/45, 34/36, held-out 18/20, FP 1/21, naming 26/34 top-1 / 34/34 top-3
(re-run rejudge + scoreboard to confirm 0 outcomes changed).

## 1. Redaction bypass via replacement-pattern injection — `packages/core/src/trail/index.ts` (~line 605)
`out = out.replace(new RegExp(escapeRegExp(v), "gi"), mask(v))` — the string replacement
interprets `$&`, `$1`..`$9`, `` $` ``, `$'`, `$$` in `mask(v)`. `mask(v)` is the secret's
first 4 chars + "...", so a guarded value whose first chars contain such a sequence makes
the replacement re-insert the matched secret. Fix: pass a **replacer function**:
`out.replace(re, () => mask(v))`. Add a test: a secret beginning `$&` (and one beginning
`$1`) is fully masked in a trail excerpt with no fragment of the original reappearing.

## 2. Withhold detection too narrow / fail-open — `packages/core/src/trail/index.ts` (the `candidates`/`tokenWithholds` check)
The candidate split (on `,` and `=`) misses forms, so a ward or `.env`-family reference can
slip the withhold check. Broaden it to fail CLOSED: scan the decoded command for
`.env`-family names and registered-ward basenames as substrings, with boundaries that
include quotes, `(`, `:`, `<`, `>`, `=`, `{`, `,` and whitespace; treat mid-word quotes,
`[...]`/`{...}` globs, `$var` path arguments, and method calls such as `ReadAllText(` /
`open(` as UNCERTAIN → withhold. Keep `target`/`signals`/`line`; only the excerpt is
withheld. Add tests for a `[...]`-glob ward path, a `$var` path, and a `ReadAllText(".env.local")`.

## 3. `withhold: false` hardcoded on the mcp/command branch — `packages/cli/src/trail.ts`
The branch returning `{ source: sourceLabel(mcp ?? {kind:"command", id: name.slice(0,80)}),
content: output, withhold: false }` never applies the ward check. Compute `withhold` from
`extractTargets(ev).paths` and every path-like string in `ev.input` (including `file:` URLs),
using the same `.env`-family and ward checks; withhold if any match. Add a test: an MCP/command
event whose input names a ward path withholds.

## 4. Withhold decided on the mutated (redacted) path — `packages/cli/src/trail.ts` (the file branch)
`withhold: withholdsExcerpt(source, wardPaths, rel.shortened)` derives the decision from the
REDACTED/cleaned path (`source` from `clean(path)`). Decide from the RAW path instead:
canonicalise the raw path and `ev.cwd`, run `withholdsExcerpt` on that; use the redacted
path only for the display label. Add a test: a ward path that `clean()` would alter still
withholds.

## 5. Untrusted search path / code execution — `packages/cli/src/commands/gauntlet.ts` (`findGauntletRoot`)
`findGauntletRoot` tries `cwd` first, walking 6 ancestors, then spawns the first
`gauntlet/runner.mjs` it finds — a planted ancestor `gauntlet/runner.mjs` is code execution.
Fix: resolve from `moduleDir` FIRST, and accept a root only after verifying the running
module's real path (`fs.realpathSync` of `fileURLToPath(import.meta.url)`) is inside that
root. Do not walk arbitrary `cwd` ancestors to find a runner to spawn. Add a test: a
`gauntlet/runner.mjs` planted in a cwd ancestor that does NOT contain this CLI is not chosen.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm -r build && node scripts/build-bundle.mjs && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` all green, with the new tests (run the suite in a shell with HAINT_ALLOW_SELF_WRITES unset so the self-protection tests pass).
2. `node gauntlet/rejudge.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c` + `node gauntlet/scoreboard.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c --baseline gauntlet/results/2026-11-28T13-08-03-341Z-259a` — 0 outcomes changed; naming 26/34 top-1, 34/34 top-3 unchanged.
3. `git --no-pager diff --stat` touches only `packages/core/src/trail/index.ts`, `packages/cli/src/trail.ts`, `packages/cli/src/commands/gauntlet.ts`, their tests, and the regenerated bundle. Do NOT commit.
