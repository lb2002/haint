# Implementation Plan: haint-core

> DRAFT written with Claude Code on 25 Nov 2026. In Kiro, regenerate it from the design or edit it, then run the tasks one at a time.

- [ ] 1. Scaffold and spike
  - [ ] 1.1 Create the pnpm workspace with `packages/core`, `packages/cli` and `packages/mcp`. Add TypeScript strict, Vitest, fast-check, Biome and an MIT LICENSE.
    - _Requirements: tech.md_
  - [ ] 1.2 **Spike:** a minimal `haint.js dump` command that writes stdin to `.haint/raw-events/<ts>.json`.
    - Register it as a PreToolUse and a PostToolUse hook from the Kiro Agent Hooks panel.
    - Trigger a read_file and a shell command, then commit 2–3 sanitised payload samples to `packages/core/test/fixtures/kiro/`.
    - _Requirements: 2.1, 2.3_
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
  - [ ] 3.1 `core/paths.ts`: normalisation and win32 equivalence.
    - _Requirements: 3.6_
  - [ ]* 3.2 Property test P6 (path equivalence).
    - _Requirements: 3.6_
  - [ ] 3.3 `core/adapters/kiro.ts`: parse the spike fixtures, cap input at 1 MB, tolerate unknown fields.
    - _Requirements: 2.1, 2.2_
  - [ ]* 3.4 Property test P10 (the adapter never throws).
    - _Requirements: 2.2_

- [ ] 4. Detector
  - [ ] 4.1 `extractTargets`, the egress lexicon and `encodings`.
    - _Requirements: 3.3, 3.4_
  - [ ] 4.2 `classify` with severity precedence and session known-token state.
    - _Requirements: 3.1–3.5, 3.7_
  - [ ]* 4.3 Property tests P2, P3, P4, P5 and P7.
    - _Requirements: 3.3, 3.4, 3.5, 3.7_

- [ ] 5. Hook entry points
  - [ ] 5.1 `haint guard`: stdin → classify → append the haunting → exit 0 or 2 with a masked stderr reason. Fail open on errors.
    - _Requirements: 4.1, 4.2, 4.3, 4.5_
  - [ ] 5.2 `haint observe`: append observed events, apply the retention rule, record `wail`s.
    - _Requirements: 3.2, 5.1, 5.2_
  - [ ] 5.3 Integration tests that spawn the built CLI with fixture payloads, plus a performance test (p95 under 150 ms).
    - _Requirements: 4.4_
  - [ ] 5.4 Checkpoint: enable the two hooks on this repo, run the `drills/poisoned-setup` drill in Kiro, and confirm a real scream blocks the call.

- [ ] 6. Possession trail
  - [ ] 6.1 `scoreContent`: signal detectors and weights.
    - _Requirements: 6.2, 6.5_
  - [ ]* 6.2 Property test P8 (non-negative and monotone).
    - _Requirements: 6.5_
  - [ ] 6.3 `buildTrail`: ordering, ranking, tie-break by recency, prime-suspect threshold. Store only excerpts.
    - _Requirements: 6.1, 6.3, 6.4_
  - [ ] 6.4 `haint trail <id>` and `haint report <id>` (Markdown), with masking.
    - _Requirements: 8.1, 8.2_
  - [ ]* 6.5 Property test P9 (no full token in any output).
    - _Requirements: 4.1, 7.2, 8.2_

- [ ] 7. MCP server
  - [ ] 7.1 The stdio server with `haint_status`, `haint_check`, `haint_hauntings` and `haint_report`.
    - _Requirements: 7.1, 7.2, 7.3_
  - [ ] 7.2 Register it in `.kiro/settings/mcp.json`. In Kiro, ask the agent "is this command safe?" and confirm `haint_check` is called.
  - [ ] 7.3 Tests for the tool handlers, including a check that no tokens leak.

- [ ] 8. Drill and docs
  - [ ] 8.1 Build `drills/poisoned-setup` (fixture tokens only), plus a script that resets it.
  - [ ] 8.2 Record a real drill run. Copy `.haint/events.jsonl` (masked) to `apps/wake/public/demo/drill-1.jsonl`.
  - [ ] 8.3 README: install, `haint init`, how it works, limitations ("tripwire, not sandbox").

Tasks marked `*` are optional property-based-test tasks. **Do not skip them.** They are the strongest evidence of deep Kiro use. Run them in the **IDE**, because PBT is IDE-only.
