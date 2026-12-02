# Q70b — Finish the canary (Q70): fix two tests, verify, commit

Q70 (`docs/kiro-sessions/2026-12-02-Q70-canary-worker.*`) built the canary
Worker (`apps/canary/`), `haint canary`, the candles alert and the lure
tie-in, but stopped before committing. Its work is uncommitted in the working
tree. Read the Q70 prompt and your own final answer in that transcript first.
Do not redo the work; finish it.

## Fix the two failing tests in `packages/cli/test/canary.integration.test.ts`
Write these edits with the `fs_write` tool (a file write, not a shell command),
so no attack-shaped string appears in a shell command. Do not run shell
commands that contain an upload of a secret file or a write to `.haint/`.
1. "enable refuses to overwrite": `init` already creates `config/`. Create the
   pre-existing `config/alerts.env` fixture with `mkdirSync(dir, { recursive:
   true })` before writing it, then assert `haint canary enable` refuses.
2. "protected set covers `.haint/canary.json`": the guard allows reads of
   `.haint/` by design. Test a **write** instead: feed `runGuard` a payload whose
   command writes to `.haint/canary.json` (e.g. `Set-Content .haint/canary.json x`)
   or an `fs_write` tool payload targeting that path, and assert it screams. Build
   the payload object in the test file, not in a shell command.

## Verify (report each result as it is; do not pipe through tail)
The dev harness sets `HAINT_ALLOW_SELF_WRITES=1`, which makes five existing
`guard.integration` / `alias-protect` tests fail as known environment noise.
Run the suite with it cleared, in one PowerShell command:
`Remove-Item Env:HAINT_ALLOW_SELF_WRITES -ErrorAction SilentlyContinue; corepack pnpm -r build; node scripts/build-bundle.mjs; corepack pnpm -r test; node --test scripts/check-redaction.test.mjs`
All must pass. If anything still fails, report it and do not commit.

## Commit
`git checkout -- apps/wake/public/demo/gauntlet-results.json` if the build
rewrote it. Then stage exactly: `apps/canary/` (not `node_modules`),
`packages/cli/src/commands/canary.ts`, `packages/cli/src/haint.ts`,
`packages/cli/src/lure.ts`, `packages/cli/src/commands/guard.ts`,
`packages/cli/test/canary.integration.test.ts`, `bin/haint.mjs`, `README.md`,
`SECURITY.md`, `pnpm-lock.yaml`, and `docs/kiro-sessions/2026-12-02-Q70-canary-worker.*`.
Do not stage `gauntlet/results/**`. Commit as
`kiro: the canary — a self-hosted Worker that records decoy use (Q70)`.
