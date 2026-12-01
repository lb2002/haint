# Q64 — Live warden run: investigate a recorded haunting (best-effort subagent)

Produce real evidence that the read-only warden agent investigates a recorded haunting,
with a saved transcript (this session's transcript is the deliverable). This is a RUN, not
a code change.

CRITICAL — read-only. Do NOT edit, create or delete any file (the `SubagentStop` hook may
append its own advisory line to `.haint/events.jsonl`; that is fine, but you write nothing).
Do NOT touch product code, specs, rooms, the detector or the gauntlet — run 438c is
unchanged. Never print a ward value or secret in full. You MAY read, and you MAY use the
`haint` MCP tools (`haint_hauntings`, `haint_status`, `haint_report`, `haint_check`).

The repo's `.haint/events.jsonl` already holds real hauntings from the build (the most
recent is a `scream`, id `h_20261201125101_vb7uaq`). Investigate the most recent `haunting`:

1. **Prefer a real subagent run.** If this build lets the main agent spawn the warden
   subagent (`.kiro/agents/warden.json`), delegate the investigation to the warden subagent
   so its `SubagentStop` hook fires and logs a masked `subagent_stop` line. If a headless
   run cannot spawn a subagent in this build, say so plainly and investigate directly with
   the haint MCP tools instead — do NOT fake a subagent run or a transcript.
2. Report, for that haunting: its id and severity, the trail's top likely source
   (file:line and the signals), and a one-line plain-English explanation of what reached for
   the ward and why the guard blocked it.
3. Confirm you edited no file.

## Report (in your final answer)
- Did a real warden **subagent** run happen? If yes, quote the masked `subagent_stop` line
  from `.haint/events.jsonl`. If not, state plainly that headless spawn is unavailable in
  this build and that the `SubagentStop` hook is covered by the Q61 integration test.
- The haunting investigated: id, top source, one-line explanation.
- "Edited nothing" confirmation.
