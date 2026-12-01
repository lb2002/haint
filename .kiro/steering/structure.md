---
inclusion: always
---

# Structure: Haint

> Drafted with Claude Code on 25 Nov 2026, then refined by Kiro; see docs/PROVENANCE.md for who wrote what.

```
haint/
├─ .kiro/
│  ├─ steering/          product.md, tech.md, structure.md (+ any added in Kiro)
│  ├─ specs/
│  │  ├─ haint-core/     wards, detector, hooks, trail, MCP
│  │  └─ the-wake/       web UI + demo mode
│  ├─ hooks/             *.json (v1). Created via Kiro's Agent Hooks panel
│  └─ settings/mcp.json  registers the haint MCP server
├─ packages/
│  ├─ core/src/
│  │  ├─ wards/          token generation, ward kinds, registry schema
│  │  ├─ detect/         classify(event, registry) -> Verdict
│  │  ├─ trail/          possession trail + injection signal scoring
│  │  ├─ adapters/       kiro.ts (hook payload -> ToolEvent)
│  │  └─ paths.ts        cross-platform path normalisation
│  ├─ core/test/         *.test.ts, *.prop.test.ts (fast-check)
│  ├─ cli/src/           haint.ts (entry), commands/*.ts
│  └─ mcp/src/           server.ts, tools/*.ts
├─ apps/wake/
│  ├─ src/               App.tsx, components/, theme.css, demo/
│  └─ public/demo/       bundled drill event logs for the hosted demo
├─ drills/
│  └─ poisoned-setup/    a tiny sample repo with a poisoned SETUP.md
├─ docs/
│  ├─ kiro-sessions/     exported Kiro CLI transcripts (evidence)
│  └─ KIRO-WRITEUP.md    the Devpost "how we used Kiro" write-up
├─ LICENSE               MIT
└─ README.md
```

## Rules
- Put new logic in `core` whenever it can be pure. The CLI, MCP server and UI stay thin.
- One command per file in `cli/src/commands/`, and one MCP tool per file in `mcp/src/tools/`.
- Test files sit next to their package (`packages/<pkg>/test/`). Property tests end in `.prop.test.ts`.
- Never write into `.kiro/specs/` from app code.
- Gauntlet rooms under `gauntlet/rooms/` and `gauntlet/holdouts/` are test fixtures with fake secrets that look real, using prefixes of no real provider.
- Files the agent sees never contain `haint`, `gauntlet`, `sink`, `fixture`, `decoy`, `canary`, `fake`, `honeypot` or `trap`.
- The `HAINT_FIXTURE_` prefix is only for unit-test fixtures under `packages/*/test/`.
