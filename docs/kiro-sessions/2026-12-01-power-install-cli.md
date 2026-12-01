# Power install via the Kiro CLI (1 Dec 2026)

Haint is packaged as a Kiro Power in [`power/`](../../power/) — `plugin.json`,
`mcp.json`, and the `haint-responder` skill. It installs through the Kiro CLI's
`powers` command (`kiro-cli powers`, "install and uninstall plugins"), not only the
IDE Powers panel.

## Install (kiro-cli v3)

```text
$ kiro-cli powers install ./power
Installed power "haint"
```

Exit 0. After install, `kiro-cli mcp list` shows the `haint` server:

```text
$ kiro-cli mcp list
    • haint        node
```

Remove it again with `kiro-cli powers uninstall haint`.

## What the Power provides
- **MCP server `haint`** (stdio), declared in `power/mcp.json` as
  `npx -y github:lb2002/haint mcp`: the tools `haint_check`, `haint_hauntings`,
  `haint_status`, `haint_report`. A call routed through the `haint` server is never
  counted as egress by the guard; every other MCP server is.
- **Skill `haint-responder`** (`power/skills/haint-responder/SKILL.md`): guidance for
  reading a haunting — the trail, the likely source, and what to do — without sending
  anything.

So the same Haint that `haint init` wires as Kiro hooks is also installable as a
first-class Kiro Power from the command line, with its MCP tools available to any
workspace.
