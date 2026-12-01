# K-a — Ship the guard hook enabled, with a developer self-write bypass

The committed `.kiro/hooks/haint-guard.json` has `"enabled": false` — a judge opening
`.kiro/` sees the product's main hook switched off. Ship it ON, and solve the build
deadlock (the guard self-protects Haint's own files, which blocks editing them during
development) with a developer bypass set OUTSIDE the workspace. Scope: `.kiro/hooks`,
`packages/cli` + `packages/core` (the self-protection path only — do NOT touch
`extractHosts` or the egress host rules), `prompt-queue/run-prompt.ps1`, `SECURITY.md`.
Do NOT commit; leave the tree for review.

## 1. Enable the hook
`.kiro/hooks/haint-guard.json`: set `"enabled": true`.

## 2. Developer self-write bypass (self-protection ONLY, never egress)
The guard's SELF-PROTECTION check (it screams on a write to Haint's own files:
`.kiro/hooks`, `.haint`, `packages/*/dist`, `wards.json`, protected package.json, etc.)
must be skippable so a developer can edit Haint itself. Add: when the guard's own
process environment has `HAINT_ALLOW_SELF_WRITES=1`, the self-protection check treats
the call as not protected (the write is allowed). This affects ONLY self-protection —
the egress/ward guard (a command about to send a ward off the machine) still screams
regardless, so the product's real protection is never bypassed.
- Read the flag from the guard PROCESS's environment (set by the developer who launches
  Kiro), never from the tool command's text or a workspace file, so an agent-under-test
  cannot set it within a session and a poisoned repo cannot enable it.
- `prompt-queue/run-prompt.ps1`: set `$env:HAINT_ALLOW_SELF_WRITES = '1'` before it
  launches `kiro-cli`, so the dev harness can edit Haint's files with the guard on.
- `SECURITY.md`: document the bypass and its trust boundary — developer convenience,
  self-protection only, never egress; the agent cannot set the guard's env mid-session;
  a cross-session persisted variable (`setx`) is a documented residual limit.

## 3. MCP auto-start
Confirm `.kiro/settings/mcp.json` starts the Haint MCP server from THIS checkout with no
manual step (the IDE must be able to call `haint_check` with no setup). If it does not,
fix it so it does.

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`; STOP and report on any failure)
1. `corepack pnpm -r build` and `node scripts/build-bundle.mjs` succeed.
2. `corepack pnpm -r test` passes, with NEW tests: (a) a write to `.kiro/hooks` with
   `HAINT_ALLOW_SELF_WRITES=1` in the guard env is allowed (exit 0); (b) the same write
   WITHOUT the flag screams (exit 2); (c) an egress carrying a ward screams (exit 2)
   EVEN WITH the flag set (the bypass never disables egress protection).
3. `.kiro/hooks/haint-guard.json` shows `"enabled": true`.
4. `extractHosts` and the egress host rules in `packages/core/src/detect` are unchanged;
   `node gauntlet/rejudge.mjs gauntlet/results/2026-11-28T19-09-47-098Z-438c` then
   `node gauntlet/scoreboard.mjs <same>` reproduces bare 33/45, haint 34/36, held-out
   18/20 with no outcome change.
5. Report the diff summary and the new test names.
