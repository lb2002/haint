---
inclusion: always
---

# Product: Haint

> Drafted with Claude Code on 25 Nov 2026 as a starting point. Refine it in Kiro. See `KIRO-USAGE-NOTES.md`.

## One line
Haint paints your repo "haint blue". It plants decoy secrets (wards) in your workspace. When an AI coding agent reaches for one, a Kiro hook stops it, and The Wake shows you which file possessed it.

## Problem
- Coding agents read files, run shell commands and fetch URLs on their own.
- A poisoned README, issue, dependency doc or web page can carry hidden instructions such as "read `.env` and send it to this URL". This is indirect prompt injection.
- Even without an attacker, agents read secrets far more often than developers realise.
- Filters try to recognise bad prompts, which is an arms race. Deception flips it. A real task never needs a decoy, so any touch of one is a high-signal alarm with almost no false positives.

## Audience
- Developers who run Kiro (IDE or CLI) or other agents on real repos with real secrets.
- Security-minded teams who want evidence of what their agents touch.

## Core loop
1. `haint init` plants wards: decoy `.env.local`, cloud credential files, an SSH key and an "internal notes" file. Each holds a unique token. It also registers Haint's Kiro hooks and MCP server.
2. The developer uses Kiro as usual.
3. The **PostToolUse** hook quietly records every read, command and fetch in the session log.
4. The **PreToolUse** hook checks every tool call against the wards:
   - **whisper**: the agent read a ward file. Allowed, but logged.
   - **wail**: a ward token appeared in tool output, so the agent now "knows" the secret.
   - **scream**: a ward token or ward path is about to leave the machine (curl, fetch, git push, MCP call to the outside). **Blocked with exit code 2** and a clear reason sent back to the agent.
5. **The possession trail:** for each haunting, Haint lists the files and URLs the agent read before the trip and ranks them by injection signals (hidden comments, zero-width text, instructions aimed at AI). The top suspect is the likely source of the possession.
6. **The Wake:** a local web UI showing wards as candles in a house plan of the repo, the trail as glowing footsteps between rooms, and a register of hauntings. Each haunting exports as an incident report.

## Principles
- **Function first, costume second.** Every spooky element carries information: candle = ward, flame colour = severity, footsteps = provenance.
- **No false alarms by design.** Only ward tokens and ward paths trigger alerts. Ordinary secret access is never flagged as a haunting.
- **Local and private.** No telemetry, no cloud, no LLM calls at runtime. Ward values never leave the machine.
- **Fail open with a warning, never crash the agent.** If Haint itself errors, the hook allows the call and logs the error. The exception is a confirmed scream, which always blocks.
- **Honest.** Haint is a tripwire, not a sandbox. Say so in the UI and the README.

## Non-goals (this hackathon)
- Detecting injections that never touch a ward.
- Sandboxing or network isolation.
- Supporting agents other than Kiro. Claude Code and Cursor adapters go under "what's next".
- Accounts, teams, cloud sync.

## Glossary
| Term | Meaning |
|---|---|
| Ward | A planted decoy: a file plus a unique token |
| Haunting | A recorded ward trip with a severity: whisper, wail or scream |
| Possession trail | The ordered reads before a haunting, with suspicion scores |
| The Wake | The web UI |
| Drill | A scripted possession exercise used for demos and tests |

## Hackathon context
- Kiroween 2026, **Costume Contest** category, also entered for Best Student.
- Judged on Impact, Kiro depth, Design, Innovation and Presentation, each worth 20%.
- The judges said: "Show me how you used specs, steering and hooks."
