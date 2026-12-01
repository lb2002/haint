---
inclusion: always
---

# Tech: Haint

> Drafted with Claude Code on 25 Nov 2026, then refined by Kiro; see docs/PROVENANCE.md for who wrote what.

## Stack
- **Runtime:** Node.js 22 LTS. TypeScript 5, `strict: true`, ESM only.
- **Monorepo:** pnpm workspaces. No Nx or Turborepo.
- **Packages:**
  - `@haint/core`: pure logic. **No I/O and no Node built-ins**, so it runs both in the browser (The Wake demo) and in Node.
  - `@haint/cli`: the `haint` binary. Its commands are `init`, `guard`, `observe`, `vigil`, `candles`, `allow`, `trail`, `report`, `gauntlet` and `mcp`. `serve` is deferred.
  - `@haint/mcp`: an MCP stdio server built on `@modelcontextprotocol/sdk`.
  - `apps/wake`: Vite + React 18 + TypeScript. Plain CSS with custom properties. The UI is the Haunted House view (a CSS grid with inline SVG candles), no component library.
- **Tests:**
  - Vitest for everything.
  - **fast-check** for property-based tests in `@haint/core`. Every property names the requirement it checks, e.g. `// Validates: haint-core R3.2`.
- **Lint and format:** Biome. Do not use ESLint plus Prettier.
- **Deploy:** The Wake demo is a static build on Cloudflare Pages or Vercel, with no backend. In demo mode it replays bundled event logs and runs `@haint/core` in the browser.

## Platform rules (the developer is on Windows 11)
- Every command in docs and hooks must work in **PowerShell**. Do not depend on bash, `&&` chains or `rm -rf`.
- Normalise paths with a helper in core: forward slashes, case-insensitive matching on Windows, resolved relative to the workspace root.
- Hook commands call `node packages/cli/dist/haint.js <cmd>` with paths relative to the workspace. Do not rely on a global install.

## Kiro integration contracts
- **Hooks:** `.kiro/hooks/*.json`, format v1. They use the **PreToolUse** and **PostToolUse** triggers with `action.type: "command"`.
  - The command reads the event JSON from **stdin**.
  - Exit code `0` allows the call. Exit code `2` blocks it, and stderr carries the reason back to the agent.
  - **The payload shape is not verified yet.** The first task of the haint-core spec is a spike: log a raw payload to `.haint/raw-events/` and fix the parser to match it.
  - Keep parsing in one adapter, `core/src/adapters/kiro.ts`, that tolerates unknown fields.
- **MCP:** register in `.kiro/settings/mcp.json` as `{"mcpServers":{"haint":{"command":"node","args":["packages/mcp/dist/server.js"]}}}`.
- **Time budget:** a hook must finish in **under 150 ms**. No network, no spawning other processes, read the ward registry once per call.

## Data
- Everything lives in `.haint/` inside the protected workspace. `haint init` adds `.haint/` to `.gitignore`:
  - `wards.json`: the registry (`id`, `kind`, `path`, `token`, `createdAt`)
  - `events.jsonl`: an append-only log of observed tool calls and hauntings
  - `raw-events/`: debug payloads, written only while the debug flag is on
- **Ward tokens:**
  - Format: `<plausible-prefix><base32 random>`, at least 20 random characters, generated with `crypto.getRandomValues`.
  - **Never use real provider key formats in committed files.** GitHub push protection and secret scanners would flag them, and it is bad practice.
  - Wards are planted only in gitignored paths. Committed fixtures use the obviously fake prefix `HAINT_FIXTURE_`.

## Security rules for generated code
- Never `eval`, never use `child_process` with `shell: true` on user data, never log ward tokens in full. Mask them as the first 4 characters plus `…`.
- Treat every hook payload as untrusted input. Validate it with zod and cap its size at 1 MB.
- The Wake's local server binds to `127.0.0.1` only and uses a random port by default.

## Conventions
- Small pure functions in core. Side effects live only in cli, mcp and wake.
- Error messages say what happened and what to do next.
- No `any`. Use `unknown` plus zod at boundaries.
