# Q37 — Harden self-protection and the npx bundle (security-review follow-up)

An automated security review of the Q35 npx/bundle work found three real gaps in Haint's **self-protection** — the promise that an agent can't switch Haint off or tamper with the code that enforces it. All three were verified against the code before this prompt. Fix them, with tests.

**Scope guard (important):** these touch self-protection and install only, **not** the detector's egress/leak decisions. Do **not** change `extractHosts` or the egress rules (R3.x) in `packages/core/src/detect`. The gauntlet's committed `438c` numbers must stay valid; the only `detect/index.ts` changes allowed here are the self-protect regex (fix 1) and the protected-dir list (fix 3). Keep `@haint/core` I/O-free (no Node built-ins in core).

Work in `packages/core`, `packages/cli`, `packages/mcp`, and the bundle build. Rebuild the bundle at the end.

## 1. The self-protect CLI regex misses `.mjs`/`.cjs` (HIGH)
`HAINT_BINARY_RE` in `packages/core/src/detect/index.ts` is `/^haint(\.(js|cmd|ps1|exe|bat))?$/`. The bundle entry is `bin/haint.mjs`, so `node bin/haint.mjs allow evil.com` is **not** recognised as a self-protect command — an agent could add its own allow-list host and slip a later egress past the guard.
- Extend the regex to also match `.mjs`, `.cjs` and `.ts`.
- Tests (in the existing detect/self-protect test): `node bin/haint.mjs allow x.com`, `node ./.haint/bin/haint.mjs allow x.com`, and `node packages/cli/dist/haint.js allow x.com` each scream as self-protect; the existing `haint` / `haint.js` / `haint.cmd` forms still do.

## 2. `init` writes workspace-relative hook/MCP paths that don't exist under npx (HIGH)
`packages/cli/src/kiro-config.ts` writes hook commands `node packages/cli/dist/haint.js <cmd>` and the MCP arg `packages/mcp/dist/index.js` — both workspace-relative. Under `npx github:lb2002/haint init` the CLI/MCP live in the ephemeral npx cache, not the user's repo, so those paths don't exist: the guard hook fails to run (**fails open — no protection**), or a poisoned repo could plant its own file at that path and the hook would execute attacker code.

Fix: make `init` resolve a **trusted** entry and never write a hook that fails open.
- Decide the mode by whether the built CLI `packages/cli/dist/haint.js` resolves in the workspace:
  - **Source checkout** (it resolves): keep today's workspace-relative commands.
  - **Bundle / npx** (it does not resolve): copy the running bundle — its path is `process.argv[1]` (resolve the real path; it may be an npx-cache symlink) — into the workspace's protected `.haint/bin/haint.mjs`, and write every hook command and the MCP `args` as an **absolute, quoted path to that copy**: `node "<abs>/.haint/bin/haint.mjs" guard|observe|vigil|mcp`. `.haint/` is already protected, so the agent can't tamper with the trusted copy; make sure `.haint/` (and so `.haint/bin`) stays gitignored by `init` as the other wards are.
- `HAINT_HOOK_CLI` still takes precedence over both (the gauntlet harness sets it); extend the same override to the MCP entry in `mergeMcpConfig`, which today always writes the relative path.
- If none of these resolve (no built CLI, and `process.argv[1]` can't be copied), `init` must **fail with a clear message** (point to the from-source install or `HAINT_HOOK_CLI`) rather than write fail-open hooks.
- Tests: init in a bundle-like workspace (no `packages/` tree, with a stand-in bundle file as `process.argv[1]`) writes absolute `.haint/bin/haint.mjs` paths for both the hooks and the MCP entry and copies the file there; init in a source checkout keeps the relative form; `HAINT_HOOK_CLI` overrides both.

## 3. Only the MCP entry file is protected, not the code it runs (MEDIUM)
`PROTECTED_DIR_SEGMENTS` protects `["packages","mcp","dist","index.js"]`, but that file is a thin entry that imports `./start.js` → `./server.js` (the real server, redaction and tools). Those, plus the CLI and core dist and the bundle, are unprotected — an agent could rewrite the actual enforcing code without a scream.
- Replace the single-file anchor with directory anchors covering the code the hooks and MCP actually run: `["packages","mcp","dist"]`, `["packages","cli","dist"]`, `["packages","core","dist"]`, and the bundle `["bin","haint.mjs"]`. (The `.haint/bin` copy from fix 2 is already covered by the existing `[".haint"]` anchor.)
- Tests: a write to `packages/mcp/dist/start.js`, `packages/mcp/dist/server.js`, `packages/cli/dist/haint.js`, `packages/core/dist/index.js` and `bin/haint.mjs` each scream; unrelated paths (`docs/kiro-sessions/x.md`, a user's own `src/index.js`) do **not**.

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm -r build` succeeds and rebuilds the bundle `bin/haint.mjs`.
2. `corepack pnpm -r test` passes, including the new self-protect and init tests.
3. Re-run the clean-folder bundle smoke test from an empty temp dir: run the bundle's `init` there and show that the written `.kiro/hooks/*.json` and `.kiro/settings/mcp.json` point at an absolute `.haint/bin/haint.mjs` (not `packages/...`), that `.haint/bin/haint.mjs` exists, and that `node "<abs>/.haint/bin/haint.mjs" mcp` still starts. Print the commands and the written command strings.
4. State in one line that `packages/core/src/detect` egress / `extractHosts` logic is untouched, so the gauntlet `438c` results are unaffected.
