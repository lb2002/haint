# Q35 — make `npx github:lb2002/haint` and the Power's MCP registration actually work

The Q27 consistency audit found two things the docs claim but the repo can't do yet:
1. **`npx github:lb2002/haint`** (README quick start): the root `package.json` is `private` with no `bin`; only `@haint/cli` declares one. So the command does nothing.
2. **`power/mcp.json`** runs the server with `npx -y github:lb2002/haint mcp`, but the CLI (`packages/cli/src/haint.ts`) has no `mcp` command, and even if it did, the npx form above doesn't resolve.

Make both real, so a judge (or a Kiro Power) can run Haint from the GitHub repo with no clone. The repo is a pnpm workspace, so `npm install` (what `npx github:` uses) will NOT resolve `workspace:*` deps — the root bin must therefore run a **self-contained bundle** that inlines `@haint/core` (and whatever the MCP server needs), committed to the repo so no build step is required at install time.

## Do
1. **Add a `mcp` subcommand** to the haint CLI (`packages/cli/src/haint.ts`): `haint mcp` starts the existing stdio MCP server (the one in `packages/mcp`). Reuse that server; don't reimplement it. Keep the current commands (`init`, `guard`, `observe`, `vigil`, `candles`, `allow`, `trail`, `report`) working.
2. **Bundle a self-contained CLI entry.** Use a bundler already sensible for this repo (esbuild is fine) to produce one committed file — e.g. `bin/haint.mjs` — that inlines `@haint/core` and the MCP server so it runs under plain Node with no workspace resolution. A tiny set of true runtime deps may stay external if they are declared in the **root** `package.json` `dependencies` (so `npm install` fetches them); prefer inlining.
3. **Root `package.json`:** add `"bin": { "haint": "bin/haint.mjs" }` and a `"files"` list (or ensure `bin/` is not gitignored) so the bundle ships. Keep it `private: true` if that doesn't block `npx github:` (it blocks publish, not clone+install); if it does block it, drop `private` — do not publish to npm regardless. Add a `build:bundle` script and wire it into the normal build so the committed bundle can be regenerated.
4. **Point `power/mcp.json`** at the working command: `npx -y github:lb2002/haint mcp` (now that `haint mcp` exists). Leave `.kiro/settings/mcp.json` as it is (it uses the local dist and works in-repo).

## Verify it actually works from a clean folder (the whole point)
Simulate `npx github:` without needing the repo public: `npm pack` the root (or `npm pack` then `npx <the-tarball>`), in a **fresh temp dir outside the repo**, and confirm:
- `npx <tarball> --help` (or `haint --help`) lists the commands including `mcp`.
- `haint init` runs in that temp dir (plants wards, writes hooks) with no "cannot find module @haint/core" error.
- `haint mcp` starts and responds to an MCP `initialize` / `tools/list` over stdio (a short scripted stdio round-trip is fine), listing `haint_check` etc.
Paste the key lines of that clean-dir run.

## Fallback (only if a clean self-contained bundle genuinely can't be done in scope)
Do NOT leave a broken claim. Instead:
- Make `power/mcp.json` use the working in-repo form (`node` + `packages/mcp/dist/index.js`, like `.kiro/settings/mcp.json`), and
- Change the README quick start so build-from-source is the primary, working instruction and `npx github:` is clearly marked "after publish".
Report which path you took and why.

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm -r test` and `corepack pnpm -r build` pass.
2. The clean-dir verification above (paste the lines).
3. State in one line: does `npx <tarball> mcp` start the server and list tools from a folder with no node_modules of ours? (yes/no)

---
*Orchestration note: drafted by Claude Code from the Q27 audit. Kiro owns the CLI, bundler config and MCP code.*
