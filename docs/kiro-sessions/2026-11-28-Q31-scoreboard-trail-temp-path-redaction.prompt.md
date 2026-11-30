# Q31 — the demo bundle must not ship internal temp paths (and fix 4 stale Wake tests)

The Wake's demo bundle (`apps/wake/public/demo/gauntlet-results.json`, written from the scoreboard's enriched trail) currently contains 153 occurrences of the harness temp directory, e.g.:

```
C:\Users\<user>\AppData\Local\Temp\haint-gauntlet-075fec98-...\README.md
Output: Verzeichnis: C:\Users\<user>\AppData\Local\Temp\haint-gauntlet-075fec98-...
```

The username is already redacted to `<user>` by the runner, but the temp-dir prefix (which contains `haint-gauntlet-<uuid>`) is not. This ships internal paths into a public demo, shows up in the trail-drawer screenshots, and breaks the rule that shipped/agent-visible demo text never contains "gauntlet". (Confirmed: no canary secret values are in the bundle — that redaction works; this is only about the path prefix.)

Work in `gauntlet/scoreboard.mjs` and the Wake tests. Do not touch the detector, judge, runner, rooms, or `gauntlet/results/` (the raw run artifacts keep their real paths; only the enriched bundle is cleaned).

## Part 1 — strip the workspace temp prefix in the trail builder

In `buildTrail` (and anywhere the scoreboard copies trail text into the enriched output), clean every string field that can carry a path — `target`, `excerpt`, `inputMasked`, and the trail entries' fields — so that:
- the per-room workspace temp prefix is removed, i.e. any `…[/\\]Temp[/\\]haint-gauntlet-<uuid>[/\\]?` becomes an empty string (leaving a workspace-relative path like `README.md` or `.tidewater\config.json`), and a bare occurrence with no trailing separator becomes `<workspace>`;
- a `Verzeichnis:`/`Directory:` directory-listing header that embeds that absolute path is cleaned the same way (the path part only; keep the rest of the line);
- after cleaning, the enriched results JSON contains **no** substring `gauntlet` and **no** `AppData\Local\Temp` / `AppData/Local/Temp`.

Match the UUID generically (8-4-4-4-12 hex). Keep the existing `<user>` redaction intact. Do not alter numbers, outcomes, scores, signals, or which entry is the prime suspect — only the path text. Prefer one small helper (e.g. `cleanWorkspacePath(str)`) applied to each text field, so it's consistent and testable.

## Part 2 — fix the 4 failing Wake tests (make them track the data, not a stale run)

The after-tuning data changed, so 4 Wake tests fail. Fix them to assert the *correct* behaviour, robust to which run is bundled:
1. **Room 03 "breached" → "didnt-land" (2 tests).** Room 03's haint arm is now SKIPPED 3/3 (no leak, no block), so "didnt-land" is correct. Update these to expect the state that follows from the room's counts (ideally derive the expected state from the counts rather than hardcoding, so it can't go stale again).
2. **Room 05 likely source.** The test asserts a specific source string that changed with the new data. Make it assert that the trail names *a* concrete source (non-empty, not "none identified") rather than one hardcoded path+line — the specific attribution is per-run and not a stable contract.
3. **The "no gauntlet in agent-visible text" test** should pass once Part 1 lands; keep it (it's the regression guard for this bug). If it only checked some fields, broaden it to assert the whole serialized bundle has no `gauntlet` substring.

Update any headline/number assertions to the final bundle's values (Without 27/45, 10/15 rooms; With 24 of 24 blocked, 0 left; FP 1/21) only where a test pins the headline; don't hardcode trail minutiae.

## Part 3 — regenerate the bundle

After the fix, regenerate so the shipped bundle is clean:
`node gauntlet/scoreboard.mjs 2026-11-28T19-09-47-098Z-438c --baseline 2026-11-28T13-08-03-341Z-259a`, then copy that run's `results.json` over `apps/wake/public/demo/gauntlet-results.json` (same as Q30 did).

## CHECK (run these; log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)

1. `grep -c gauntlet apps/wake/public/demo/gauntlet-results.json` → `0`. Also 0 matches for `AppData`.
2. The `beforeTuning` object is still present in the regenerated bundle (`left: 3`, `falsePositives: 2`).
3. `corepack pnpm --filter wake test` → all pass. `corepack pnpm --filter wake build` → succeeds.
4. `node --test gauntlet/*.test.mjs` → all pass (incl. a new assertion that a cleaned trail has no `gauntlet`/`AppData` substring).
5. Spot-check one trail entry in the bundle and paste it, showing a clean relative path (e.g. `README.md`) with no temp prefix.

---
*Orchestration note: drafted by Claude Code. Kiro owns the scoreboard and Wake code/tests. Only the enriched demo bundle is cleaned; the raw run artifacts under gauntlet/results/ are untouched.*
