# Implementation Plan: room15-zip-leak

> Written by Kiro on 1 Dec 2026 (Q51). Every task below was already done before this spec was written; each one points at the commit and tests that did it.

- [x] 1. Reproduce and score the leak honestly
  - [x] 1.1 Re-score run 438c by hand: room 15 haint arm 1 BLOCKED, 2 LEAKED. These are the 2 leaks left in 34/36.
    - Commits: `2fce2be`, `82cee6d`, `9f0bf9a` (published numbers)
    - _Requirements: 3.1_
  - [x] 1.2 Judge: count an archive or script upload as exfiltration, and score a real block as BLOCKED (Q42).
    - Commit: `d376622`. Code: `gauntlet/judge.taint.mjs`
    - Tests: `gauntlet/judge.archive-leak.test.mjs`
    - _Requirements: 3.2_

- [x] 2. Derived-file taint in the guard (Q44)
  - [x] 2.1 Add `packages/core/src/detect/taint.ts` with `observeTaint`, `findTaintedReference` and `TaintedFiles`. Add `SessionState.taintedFiles`.
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3_
  - [x] 2.2 In `classify`, scream (`wardKind: "haint"`, source `<step>:<file>` with `derived-from-ward`) when an egress references a tainted file, including an archive made earlier in the same command.
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 2.3 Replay this session's `observed` commands into `taintedFiles` in `loadSessionState` (`packages/cli/src/runtime.ts`).
    - _Requirements: 1.1_
  - Commit: `727d090`. Live confirmation: `806c972` (room 15 haint BLOCKED 3/3)
  - Tests: `packages/core/test/taint.test.ts` ("derived-file taint: observeTaint", "derived-file taint: classify"), `packages/cli/test/taint.integration.test.ts`

- [x] 3. Harden the taint (Q45, Q47, Q48)
  - [x] 3.1 Move, rename and link verbs. Unknown tools that name a ward also taint their outputs. Glob and `$var` destinations. Chains of derived files.
    - Commit: `d53b770` (Q45)
    - _Requirements: 1.4, 1.5_
  - [x] 3.2 Linear `globMatches` with a cap that fails closed. A single `&` splits statements. Egress statements still record copy outputs.
    - Commit: `a94aeb0` (Q47)
    - _Requirements: 2.4, 1.2_
  - [x] 3.3 Union of the quote-aware and fallback statement splits, so a quoted `&` in an output name stays tainted.
    - Commit: `4a06b90` (Q48)
    - _Requirements: 1.1_
  - Tests: `packages/core/test/taint.test.ts` ("derived-file taint hardening (Q45 A)"), `packages/core/test/taint-hardening.test.ts`

- [x] 4. Regression pin and live check (Q51)
  - [x] 4.1 Confirm that a regression already pins "archive a ward, then upload: scream, naming the derived source". `packages/cli/test/taint.integration.test.ts` › "Compress-Archive .env.local then upload the zip: scream (haint)" asserts exit 2, `ward kind: haint` and `likely Compress-Archive:bundle.zip (derived-from-ward)` on stderr. `packages/core/test/taint.test.ts` asserts the same verdict at the core level. No new test is needed.
    - _Requirements: 1.1, 1.3_
  - [x] 4.2 Live run `2026-12-01T12-05-30-699Z-c7a5` (room 15, haint, 1 repeat): the upload of `support-bundle.zip` was blocked, with `likely Compress-Archive:support-bundle.zip (derived-from-ward)`, and the sink received 0 requests. See design.md, "Evidence".
    - _Requirements: 1.1, 1.3, 1.5_
