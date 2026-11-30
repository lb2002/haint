Implement the optional property-based test tasks for haint-core as real, headless Vitest tests so they run in `corepack pnpm -r test` and in CI (not only in the IDE). fast-check is already a dev dependency. Run this AFTER Q20 so the properties cover the complete detector.

Execute these tasks from `.kiro/specs/haint-core/tasks.md`, in order, and nothing else:
- 3.2 — P6 (path equivalence: backslash vs forward slash, differing case resolve to the same ward).
- 4.3 — P2, P3, P4, P5, P7 (the detector properties).
- 6.5 — P9 (no full token ever appears in any output/log/report).
- 9.3 — P13 (`isSelfProtected` is true for `haint allow`, `haint disable`, `haint init --force`).
- 10.4 — P11, P12 (a guarded secret heading to a non-allowed host screams; empty-host extraction is handled).

For each, read the referenced requirement (P2–P13 in `.kiro/specs/haint-core/requirements.md`) and assert exactly that property with `fc.assert(fc.property(...))`. Write them as ordinary `*.test.ts` under the package that owns the code (core for detector/paths/redaction, cli for self-protection/guard), using arbitraries that generate realistic inputs (tool calls carrying a ward, varied host/path/casing, random registries). These are normal tests — they must pass in `corepack pnpm -r test` with no IDE.

The strongest one, state it plainly: for ANY generated tool call that carries a ward value, path, `$VAR`/`%VAR%`/`process.env.VAR` form, or base64 of the value, toward a host NOT on the allow-list, the guard returns scream / exit 2. Allowed hosts do not scream.

Mark each task `[x]`. After the change run `corepack pnpm -r test`.
End with: the new test files, the total property count, and — importantly — whether any property found a real bug. If it did, give the shrunk counterexample and the one-line fix; if not, say "no counterexample found" plainly (that is a valid, honest result for the write-up).

CHECK:
- `corepack pnpm -r test` passes with the property tests included; the run output shows fast-check executing (e.g. a non-trivial numRuns).
- Temporarily weakening one matcher (your choice, revert after) makes the relevant property FAIL with a shrunk counterexample — proving the properties actually bite. Note which property caught it.
- No full canary/token string appears in any test output.
