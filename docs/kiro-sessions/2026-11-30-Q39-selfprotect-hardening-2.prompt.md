# Q39 — Self-protection hardening, round 2 (follow-up security review of Q37)

A second automated security review of the Q37 self-protection work found more gaps. Fix the real ones below, with tests. Same scope guard as Q37: **do not touch `extractHosts` or the egress rules (R3.x) in `packages/core/src/detect`** — only the self-protect/trust-anchor code and `kiro-config.ts`. The gauntlet `438c` numbers must stay valid. Keep `@haint/core` I/O-free (realpath/fs work belongs in the CLI layer, not core).

## 1. Source-mode spoofing by a poisoned repo (HIGH)
`resolveHaintEntry` in `packages/cli/src/kiro-config.ts` chooses "source checkout" mode whenever `packages/cli/dist/haint.js` merely *exists* in the workspace. A poisoned repo could ship its own file at that path, so `npx github:lb2002/haint init` would wire the guard to run **the attacker's file**.
- Use source mode only when `init` is actually running from that built CLI: compare `realpathSync(bundlePath)` with `realpathSync(join(workspaceRoot, SOURCE_CLI))`, and require them equal. Also require `SOURCE_MCP` (`packages/mcp/dist/index.js`) to exist. Otherwise fall through to the bundle-copy path.
- Test: with `bundlePath` pointing at the real built CLI → source mode; with a *different* `bundlePath` but a `packages/cli/dist/haint.js` present in the workspace → NOT source mode (it copies the bundle instead).

## 2. Drop the absolute hook path; use a safe relative command (MEDIUM — removes a shell-injection vector)
Q37 writes `node "<abs>/.haint/bin/haint.mjs"`. An absolute workspace path can contain shell metacharacters, and it's unnecessary: hooks run from the workspace root (the original design wrote the relative `node packages/cli/dist/haint.js`, which fired — see the Q16 block). 
- Bundle-copy mode: write the **relative** command `node .haint/bin/haint.mjs <cmd>` and MCP args `[".haint/bin/haint.mjs","mcp"]`. Source mode keeps the relative `node packages/cli/dist/haint.js` / `packages/mcp/dist/index.js` as before. (`HAINT_HOOK_CLI` is still used verbatim.) No absolute paths are written, so there's no path-metacharacter injection.
- Update the init tests that assert the written commands accordingly.

## 3. Symlink-safe bundle copy (MEDIUM)
The copy into `.haint/bin/haint.mjs` follows symlinks, so a poisoned repo that pre-plants `.haint`, `.haint/bin`, or the target as a symlink/junction could redirect the write or make the "protected" copy point elsewhere.
- Before copying: `lstatSync` `.haint`, `.haint/bin` and the target; if any is a symlink/junction, refuse with a clear error. Confirm `realpathSync` of the `.haint` dir resolves inside the workspace root. Remove any existing target, then copy with `copyFileSync(..., constants.COPYFILE_EXCL)`.
- Test: a symlinked `.haint` (or target) makes `init` throw rather than copy through it.

## 4. Resolve symlink/alias before the protected-path check (HIGH)
`isProtectedPath` matches on path segments but never resolves symlinks, so an agent can write through a symlink alias (e.g. `evil -> .kiro/hooks/haint-guard.json`) to a protected file without a scream.
- In the **CLI guard layer** (where fs is available, not in core), before the protected-path check, resolve each candidate path to its realpath — resolving the nearest existing ancestor when the target itself doesn't exist yet — and run the protected check on the resolved path as well as the literal one. A symlink/junction that resolves to a protected path must scream.
- Also add to `PROTECTED_DIR_SEGMENTS`: `node_modules/@haint` (if Haint is ever installed as a dep) and `packages/{cli,core,mcp}/package.json` (their `main`/`bin` are trust anchors).
- Tests: a write to a symlink that resolves into `.kiro/hooks` or `packages/*/dist` screams; a write to `node_modules/@haint/core/dist/index.js` and to `packages/cli/package.json` scream.

## 5. Fix the fallback write-up link branch
`apps/wake/scripts/inject-fallback.mjs` builds `WRITEUP_URL` with `/blob/main/` — the repo's default branch is **master**. Change `blob/main` to `blob/master`. (Rebuild the wake so `dist/index.html` picks it up.)

## 6. Document the two accepted limits (not fixes)
Add to `SECURITY.md` a short note, in the existing style, for the two findings we accept rather than fix:
- The `HAINT_HOOK_CLI` override target is trusted by the operator who sets it (it is an env var the agent cannot set) and is not separately added to the protected set; point it at a path the agent cannot write.
- Deleting an **ancestor** directory of the dev-only `packages/*/dist` (e.g. `rm -rf packages`) is not caught; those paths exist only in Haint's own checkout, where the guard is off during the build. A user/npx install keeps all enforcing code under `.haint/`, which **is** protected (so `rm -rf .haint` screams).

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm -r build`, `node scripts/build-bundle.mjs`, and `corepack pnpm --filter "wake..." build` all succeed, under budget.
2. `corepack pnpm -r test` passes, including the new source-mode, symlink-copy and realpath-alias tests.
3. Clean-folder smoke test: `node <repo>/bin/haint.mjs init` in an empty temp dir now writes the **relative** `node .haint/bin/haint.mjs` commands; print them.
4. One line confirming `extractHosts`/egress logic is untouched, so `438c` is unaffected.
