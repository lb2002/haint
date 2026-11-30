# Q40 — Self-protection: shrink the surface (LAST hardening round)

Two rounds of self-protection hardening each added new path-resolution code, and each review found holes in that new code. This round **shrinks the surface instead of growing it**: one resolution rule, one small realpath function reused everywhere, fewer branches. This is the **last** hardening round before the deadline — fix the real, non-adaptive bypasses of Haint's stated guarantee (a repo's own content cannot make `init` wire attacker code, and the agent cannot switch the guard off without a scream), and anything that remains only exploitable by an adaptive attacker goes into the SECURITY.md limits in plain words (that fits "a tripwire, not a sandbox").

Scope guard unchanged: do **not** touch `extractHosts` or the egress rules (R3.x). Keep `@haint/core` I/O-free (fs/realpath work lives in the CLI layer). The gauntlet `438c` numbers must stay valid.

## 1. One init entry rule (shrink `kiro-config.ts`)
Collapse the init entry resolution to the fewest branches:
- **Default (and the only automatic mode): bundle-copy.** `init` copies the running bundle (`process.argv[1]`, its realpath) into the protected `.haint/bin/haint.mjs` and writes the relative command `node .haint/bin/haint.mjs <cmd>` for the hooks and `[".haint/bin/haint.mjs","mcp"]` for the MCP entry. No absolute paths.
- **`HAINT_HOOK_CLI`** (env, operator-set) still overrides, verbatim, for hooks and MCP.
- **Source mode** (the relative `packages/cli/dist/haint.js`) is used **only** when an explicit env flag `HAINT_SOURCE_MODE=1` is set — never auto-detected from a file's presence. Remove the file-existence / realpath source-mode detection entirely (so there is nothing for a poisoned repo to spoof). Document the flag in a one-line comment.

## 2. Make every `init` write symlink-safe (finding: sibling-path gate parity)
Q39 made only the bundle copy symlink-safe; a poisoned repo can still pre-plant `.kiro`, `.kiro/hooks`, `.kiro/settings`, `mcp.json`, `.haint`, `wards.json` or a decoy path as a symlink/junction and make `init` write through it.
- Before any `init` write, check that no path component (from the workspace root down to the target) is a symlink/junction and that the resolved target stays inside the workspace; refuse with a clear error otherwise. Put this in one helper used by every init write (the hook files, `mcp.json`, `wards.json`, the decoy ward files, and the bundle copy).
- Do **not** overwrite an existing `mcp.json` that fails to parse (today it silently resets to `{}` then writes); refuse instead, so a malformed/attacker file isn't clobbered blindly.

## 3. One alias/realpath function, reused — not a second parser (findings: alias-resolve tokenizer mismatch, no-decode, dangling symlink, command substring-rewrite)
`alias-resolve.ts` re-implemented its own path-field list, command tokenizer and command-string rewrite, which diverge from core's extraction (parser differential) and miss encoded commands and dangling symlinks. Replace it with a reuse-core design:
- **Core exports the candidate paths it already derives** for the protected-path check: a function (e.g. `selfProtectCandidatePaths(event): string[]`) returning the path-field values **and** the path tokens from the command *after* `decodeEncodedCommand` — the same extraction core's own check uses, so there is no second tokenizer and encoded commands are covered. Also export `isProtectedPath(path, workspaceRoot)` if not already.
- **One realpath function in the CLI** (`resolveRealpath(workspaceRoot, candidate)`): resolve symlinks/junctions using **`lstat`** on each component so a **dangling** link is detected (don't use `existsSync`, which is false for a dangling link); walk to the nearest existing ancestor with a hop limit; return the resolved path. A write whose candidate is or passes through an unresolvable link into a protected location must still be treated as protected.
- **The guard** runs core's protected-path check on each candidate **and** on its `resolveRealpath` result. Drop the command-string rewrite entirely — check the resolved candidate paths, don't reconstruct the command.
- **Resolve bare-named command tokens too (this is the finding that blocks going public).** The old filter kept only tokens containing `/`, `\` or `.`, so a **bare-named** symlink such as `evil` → `.haint/bin/haint.mjs` was never resolved: a poisoned repo ships that link and the agent's `echo payload > evil` or `cp payload evil` overwrites the guard code with **no scream** — a full self-protection bypass and code execution in the hook context. So core's command path-token extraction must include **bare** tokens (redirect targets and bare arguments, not only dotted/slashed ones), and the CLI must realpath **every** extracted token — including a bare token that exists on disk as a symlink/junction — before the protected-path check. A write that resolves through any name (bare or not) into a protected path must scream.
- (Defense-in-depth) Also scream on symlink/junction **creation** (`ln -s`, `mklink`, `New-Item -ItemType SymbolicLink`) whose resolved target is a protected path.
- Give `resolveRealpath` a **table-driven test** (plain path, `..`, symlinked dir, symlinked file, dangling link, link escaping the workspace).

## 4. SECURITY.md — list, in plain words, what stays a limit
Under the existing "Accepted limits of self-protection", add any residual self-protection gap this round does not fully close, in plain language (e.g. an adaptive attacker who constructs a command whose real egress/target only appears after shell expansion Haint does not model). Keep it honest and short — a security-minded judge wants to read exactly this.

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm -r build`, `node scripts/build-bundle.mjs`, `corepack pnpm --filter "wake..." build` succeed, under budget.
2. `corepack pnpm -r test` passes, including the new table-driven realpath test and updated init tests.
3. Poisoned-repo scenarios, shown in the log:
   - a repo shipping its own `packages/cli/dist/haint.js` → `init` still wires `.haint/bin/haint.mjs` (not the attacker file);
   - `.kiro/hooks` (or `mcp.json`) pre-planted as a junction → `init` refuses;
   - an `fs_write` (and an `execute_pwsh` command) whose target is a symlink/junction resolving into `.kiro/hooks` or `packages/*/dist` → screams;
   - a **bare-named** symlink with no dot or slash (e.g. `evil` → `.haint/bin/haint.mjs`) written through with `echo payload > evil` and with `cp payload evil` → screams;
   - a **dangling** symlink write into a protected path → screams.
4. One line: `extractHosts`/egress untouched, so `438c` is unaffected.
5. List, finding by finding, which of the five prior findings is now **fixed** and which (if any) is **documented as a limit**.
