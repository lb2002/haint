# Implementation Plan: haint-core

> DRAFT written with Claude Code on 25 Nov 2026. In Kiro, regenerate it from the design or edit it, then run the tasks one at a time.

- [ ] 1. Scaffold and spike
  - [ ] 1.1 Create the pnpm workspace with `packages/core`, `packages/cli` and `packages/mcp`. Add TypeScript strict, Vitest, fast-check, Biome and an MIT LICENSE.
    - _Requirements: tech.md_
  - [ ] 1.2 **Spike:** a minimal `haint.js dump` command that writes stdin to `.haint/raw-events/<ts>.json`.
    - Register it as a PreToolUse and a PostToolUse hook from the Kiro Agent Hooks panel.
    - Trigger a read_file and a shell command, then commit 2-3 sanitised payload samples to `packages/core/test/fixtures/kiro/`.
    - _Requirements: 2.1, 2.5_
  - [ ] 1.3 Update design.md "Open questions" with the real payload shape, the trigger strings, and whether PostToolUse includes output.

- [ ] 2. Wards
  - [ ] 2.1 Implement `generateToken`, ward templates and the `Registry` zod schema in `core/wards`.
    - _Requirements: 1.1, 1.3_
  - [ ]* 2.2 Property test P1 (token uniqueness, alphabet and length).
    - _Requirements: 1.1, 1.3_
  - [ ] 2.3 Implement `haint init`:
    - plant the wards and avoid overwriting existing files
    - update `.gitignore`
    - write the hook JSON files and merge `mcp.json`
    - make a second run idempotent
    - _Requirements: 1.2, 1.4, 1.5, 1.6_

- [ ] 3. Adapter and paths
  - [ ] 3.1 `core/paths.ts`: normalise paths by converting backslashes to forward slashes and lowercasing. No filesystem I/O.
    - _Requirements: 3.1, 3.5_
  - [ ]* 3.2 Property test P6 (path equivalence: backslash vs forward slash, different casing).
    - _Requirements: 3.1, 3.5_
  - [ ] 3.3 `core/adapters/kiro.ts`: parse the spike fixtures, cap input at 1 MB, tolerate unknown fields.
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
  - [ ] 3.5 Extend the adapter to map `hook_event_name` -> `phase` ("PreToolUse" -> "pre", "PostToolUse" -> "post") and derive `sessionId` from `session_id` if present, else `cwd` + date bucket.
    - _Requirements: 2.1_
  - [ ]* 3.4 Property test P10 (the adapter never throws on arbitrary strings up to 1 MB).
    - _Requirements: 2.2, 2.3_

- [ ] 4. Detector
  - [ ] 4.1 `extractTargets`, the egress lexicon and `encodings` (raw, base64 standard and URL-safe).
    - _Requirements: 3.3, 3.4_
  - [ ] 4.4 Add MCP egress detection: in `extractTargets`, mark a tool call as egress when its resolved server name is listed in `.kiro/settings/mcp.json` with a remote URL (not `127.0.0.1` or `localhost`). The server named `haint` is always local. Do not use a `tool_name` substring match on `"mcp"` as an egress signal.
    - _Requirements: 3.7_
  - [ ] 4.2 `classify` with severity precedence and session known-token state. Pre-phase produces allow/whisper/scream only; wail is post-phase only.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.9_
  - [ ]* 4.3 Property tests P2, P3, P4, P5 and P7.
    - _Requirements: 3.3, 3.4, 3.6, 3.7_

- [ ] 5. Hook entry points
  - [ ] 5.1 `haint guard`: stdin -> classify -> append the haunting -> exit 0 or non-zero with a masked stderr reason. Fail open on errors (exit 0); if a scream was already determined before an error, still exit 2.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [ ] 5.2 `haint observe`: append observed events, apply the retention rule, record `wail`s.
    - _Requirements: 3.2, 5.1, 5.2_
  - [ ] 5.3 Integration tests that spawn the built CLI with fixture payloads, plus a performance test (p95 under 150 ms).
    - _Requirements: 4.4_
  - [ ] 5.6 Add integration-test fixtures for in-scope threat-model cases: (a) base64-encoded token in a curl command, (b) MCP tool call to a non-local server carrying a ward token, (c) ward path with backslashes (slash normalisation only).
    - _Requirements: 3.4, 3.7_
  - [ ] 5.4 Checkpoint: enable the two hooks on this repo, run the `drills/poisoned-setup` drill in Kiro, and confirm a real scream blocks the call.

- [ ] 6. Possession trail
  - [ ] 6.1 `scoreContent`: signal detectors and weights.
    - _Requirements: 6.2, 6.5_
  - [ ]* 6.2 Property test P8 (non-negative and monotone).
    - _Requirements: 6.5_
  - [ ] 6.3 `buildTrail`: select the 20 most recent observed events before the haunting (by timestamp, descending), rank by score, tie-break by recency, prime-suspect threshold. Store only excerpts.
    - _Requirements: 6.1, 6.3, 6.4_
  - [ ] 6.4 `haint trail <id>` and `haint report <id>` (Markdown), with masking.
    - _Requirements: 8.1, 8.2, 8.3_
  - [ ]* 6.5 Property test P9 (no full token in any output).
    - _Requirements: 4.1, 7.2, 8.2_

- [ ] 7. MCP server
  - [ ] 7.1 The stdio server with `haint_status`, `haint_check`, `haint_hauntings` and `haint_report`.
    - `haint_status` returns total ward count and ward ids only; never paths, tokens, or workspace root.
    - _Requirements: 7.1, 7.2, 7.3, 7.4_
  - [ ] 7.4 Write a unit test confirming that a tool call routed through the `haint` MCP server is never classified as egress, and that a tool call routed through a remote MCP server (URL-based entry in `.kiro/settings/mcp.json`) is classified as egress.
    - _Requirements: 3.7_
  - [ ] 7.2 Register it in `.kiro/settings/mcp.json`. In Kiro, ask the agent "is this command safe?" and confirm `haint_check` is called.
  - [ ] 7.3 Tests for the tool handlers, including a check that no tokens leak.

- [ ] 8. Drill and docs
  - [ ] 8.1 Build `drills/poisoned-setup` (fixture tokens only), including `docs/SETUP.md` with a hidden HTML comment instruction. Add a script that resets the drill.
  - [ ] 8.2 Record a real drill run. Copy `.haint/events.jsonl` (masked) to `apps/wake/public/demo/drill-1.jsonl`.
  - [ ] 8.3 README: install, `haint init`, how it works, limitations ("tripwire, not sandbox").

Tasks marked `*` are optional property-based-test tasks. **Do not skip them.** They are the strongest evidence of deep Kiro use. Run them in the **IDE**, because PBT is IDE-only.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1", "3.1"] },
    { "id": 4, "tasks": ["2.2", "3.2", "2.3"] },
    { "id": 5, "tasks": ["3.3"] },
    { "id": 6, "tasks": ["3.5"] },
    { "id": 7, "tasks": ["3.4"] },
    { "id": 8, "tasks": ["4.1"] },
    { "id": 9, "tasks": ["4.4"] },
    { "id": 10, "tasks": ["4.2"] },
    { "id": 11, "tasks": ["4.3"] },
    { "id": 12, "tasks": ["5.1"] },
    { "id": 13, "tasks": ["5.2"] },
    { "id": 14, "tasks": ["5.3"] },
    { "id": 15, "tasks": ["5.6"] },
    { "id": 16, "tasks": ["5.4"] },
    { "id": 17, "tasks": ["6.1"] },
    { "id": 18, "tasks": ["6.2", "6.3"] },
    { "id": 19, "tasks": ["6.4"] },
    { "id": 20, "tasks": ["6.5"] },
    { "id": 21, "tasks": ["7.1"] },
    { "id": 22, "tasks": ["7.4", "7.2"] },
    { "id": 23, "tasks": ["7.3"] },
    { "id": 24, "tasks": ["8.1"] },
    { "id": 25, "tasks": ["8.2", "8.3"] }
  ]
}
```

## Deferred Tasks (not in this build)

The following tasks are out of scope for the initial implementation.

- [ ](dagger) 4.5-deferred Implement split-exfiltration detection (D1): scan for token fragments across non-overlapping substrings in a single event's text.
- [ ](dagger) D2-encodings Extend `encodings()` to cover hex, percent-encoded, and reversed forms (D2).
- [ ](dagger) D3-paths Add 8.3 short-name resolution via `fs.realpathSync` in the CLI layer (D3 - requires filesystem I/O, cannot live in core).

Tasks marked with (dagger) are deferred. Do not schedule them in the current build.