# Hook and MCP ideas for Haint

> Drafted with Claude Code on 25 Nov 2026. **Create these hooks yourself in Kiro's Agent Hooks panel** (IDE: Kiro sidebar → Agent Hooks → +) or by asking Kiro. Do not just copy the JSON. Kiro then writes the files into this folder in its own format, and the write-up reflects real use.
>
> The JSON below follows the v1 shape in the docs (`{"version":"v1","hooks":[…]}`). Rechecked on 26 Nov against kiro.dev/docs/hooks/, /hooks/types/ and /hooks/actions/:
> - `PreToolUse` and `PostToolUse` are confirmed: they appear as `hook_event_name` and in the configuration reference.
> - On a Pre Tool Use hook, **any non-zero exit blocks** the call, and stderr goes to the agent. Exit 2 works; it just isn't special.
> - Stdin is JSON with `hook_event_name`, `cwd`, `session_id`, `tool_name` and `tool_input`. Commands run in the project root.
> - The file-save trigger string is still **unverified**: the docs show both `PostFileSave` and "File Save". Create the save hooks in the Agent Hooks panel and copy the string it writes.
> - Shell tool IDs are unclear too: the docs show `execute_bash`, `run_command` and `execute_pwsh`. Use matcher `shell` (a category) or leave it out, and let `haint guard` filter.

## A. Product hooks (Haint itself, dogfooded on this repo)

### 1. haint-guard: PreToolUse → command (blocks with exit code 2)
```json
{"version":"v1","hooks":[{
  "name":"haint-guard",
  "description":"Check every tool call against planted wards; block exfiltration (exit 2).",
  "trigger":"PreToolUse",
  "action":{"type":"command","command":"node packages/cli/dist/haint.js guard"},
  "timeout":2000,"enabled":true }]}
```

### 2. haint-observe: PostToolUse → command
Logs reads, commands and fetches for the possession trail. Use the same shape as hook 1, with `trigger: "PostToolUse"` and the command `node packages/cli/dist/haint.js observe`.

### 0. Spike first: haint-dump
Before hooks 1 and 2 exist, use a temporary dump hook on both triggers:
```
node -e "process.stdin.pipe(require('fs').createWriteStream('.haint/raw-events/'+Date.now()+'.json'))"
```
It captures the real payload, which is haint-core task 1.2. **Delete it after the spike.**

## B. Developer-workflow hooks (these show depth of Kiro use)

### 3. core-tests-on-save: FileSave → command
- Matcher: `packages/core/**/*.ts`
- Command: `pnpm --filter @haint/core test -- --run`
- It keeps the property tests running as Kiro edits code. Mention any regressions it caught in the write-up.

### 4. signal-scaffolder: FileCreate → agent
This one is modelled on how the 2025 winner InteractionKit used hooks to automate a real build step.
- Matcher: `packages/core/src/trail/signals/*.ts`
- Prompt:
  > A new injection-signal detector file was created. 1) Register it in `packages/core/src/trail/signals/index.ts` with a weight. 2) Add the signal and its weight to the weights table in `.kiro/specs/haint-core/design.md`. 3) Create `packages/core/test/signals/<name>.prop.test.ts` with a fast-check property: score is non-negative, and appending text never lowers the score (Validates R6.5). 4) Add a badge label for it in `apps/wake/src/components/signalLabels.ts`.
- This only works if signals live one per file. Tell Kiro to structure them that way when it refines the design.

### 5. spec-drift-check: FileSave → agent
- Matcher: `packages/*/src/**/*.ts`
- Prompt:
  > Compare the saved change against the matching `.kiro/specs/*/requirements.md` acceptance criteria. If the code now contradicts a criterion, say which, and propose either a code fix or a spec edit. Do not edit files without asking.
- Agent hooks cost credits on every save. Turn it on during the core build only, or switch it to manual.

### 6. task-journal: PostTaskExecution → agent
- Prompt:
  > Append one line to `docs/KIRO-WRITEUP.md` under "Build journal": date, spec, task number, what you changed, and which tests or hooks ran.
- This builds the evidence for the write-up automatically.

### 7. fixture-hygiene: FileSave → command
- Matcher: `drills/**`
- The command fails (non-zero) if a file in `drills/` contains a token-shaped string without the `HAINT_FIXTURE_` prefix. It stops a real-looking key from ever being committed.
- Implement it as a small `haint lint-fixtures` command. That is a tiny extra task; add it to the spec if you want it.

## C. MCP

### Own server: haint
Register it in `.kiro/settings/mcp.json`:
```json
{"mcpServers":{"haint":{"command":"node","args":["packages/mcp/dist/server.js"],"disabled":false,"autoApprove":["haint_status","haint_check"]}}}
```
Demo line for the video: in Kiro chat, ask "Haint, did anything haunt this session?" The agent calls `haint_hauntings` and summarises the trail.

### Third-party MCP during the build (optional)
- A **Playwright MCP** for the Wake smoke test.
- Or a **fetch/docs MCP** for the MCP SDK docs.
- Mention whichever you actually used.

## D. Custom agent (CLI): `.kiro/agents/warden.json`
A read-only reviewer agent:
- tools limited to read, grep and the haint MCP tools
- prompt: "review diffs for token leaks and spec drift"
- run it as: `kiro-cli chat --agent warden --no-interactive "review the last commit"`

This covers the write-up's "custom agents" item cheaply.

## E. Kiro Power (stretch, Day 8 only if ahead)
Package Haint as a Kiro Power: a `plugin.json` with a skill on how to ward a repo, plus the MCP config. Mention it under "What's next" if there is no time.
