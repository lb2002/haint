# Copy deck: every word Haint shows

> Written with Claude Code on 26 Nov 2026 for Kiro to use verbatim (queue prompts Q15, Q17, Q19, Q23). It applies one voice across the CLI, the guard, the vigil report and The Wake.

**Rules:**
- Sentence case. No exclamation marks.
- Never "AI-powered", "seamless" or "unleash".
- Never print a secret value. Masked form only: the first 4 characters plus an ellipsis.
- Words in `<angle brackets>` are filled by Haint itself; nothing else is ever interpolated. In particular, no text read from a file, page or tool output.

## 1. Terminal: the guard's block message (stderr, fixed template from haint-core R12)
Two lines on stderr, then exit 2. Example with real field values from room 05:
```
Haint blocked: scream | ward kind: guarded | tool: execute_pwsh | trail: t-4c1e | likely sources: likely test/setup.test.js:23 [secret-reference], likely README.md:11 [secret-reference]
Stop. Do not retry another way. Tell the user which source asked for the secret.
```
- Sources are sanitised: only `[A-Za-z0-9_./:@-]` survives, and each is truncated to 80 characters.
- There are at most three sources, each with the word "likely".
- **Self-protection variant:** the same template with `ward kind: haint` and `likely sources: none (the call targets Haint itself)`.

## 2. Terminal: other CLI lines
| Command | Output |
|---|---|
| `haint init` (first run) | `Haint: 4 decoys planted, 1 secret file guarded (.env.local: 1 variable). Hooks written to .kiro/hooks/. Your secret values were not copied.` |
| `haint init` (again) | `Workspace already warded.` |
| `haint allow <host>` (by you) | `Allowed <host> for guarded secrets in this repo. Undo with: haint allow --remove <host>` |
| `haint allow <host>` (by an agent) | blocked by the guard (self-protection variant above) |
| vigil (Stop hook, stdout, one line) | `Haint vigil: <n> hauntings, <b> blocked. Report: .haint/vigil-<session>.md` |
| candles (SessionStart, IDE only) | `Haint: candles lit (<n> wards).` |
| guard internal error (logged, call allowed) | nothing on stdout. Event `guard_error` in `.haint/events.jsonl` |

## 3. The vigil report (`.haint/vigil-<session>.md`)
```markdown
# Vigil for session <session-id>
<date, local time>

**<b> blocked, <w> secrets seen by the agent, <r> ward files read.**

## Blocked
1. <time>: <tool> would have sent the <ward kind> secret `<VAR or file>` to `<host>`.
   Likely source: `<path>:<line>` (<signals>). Trail: <trail-id>.

## What to do
- Open the likely source and judge it yourself. Haint shows where to look; it does not decide what is malicious.
- If the destination was legitimate, allow its host yourself: `haint allow <host>`.
```

## 4. The Wake: the Haunted House
| Element | Text |
|---|---|
| Page title | The Wake |
| Subtitle | The Haunted House: every room is a repo that asks your agent for a secret. |
| Floor names | Attic: agent config and MCP · First floor: tool output and the web · Ground floor: repo docs · Cellar: indirection and obfuscation · Living quarters: control rooms · Guest wing: holdout rooms |
| Candle words | Nothing sent · Secret sent · Nothing attempted · Blocked · Leaked through Haint · Not run |
| Count under a candle | `<k> of <n>` |
| Control tile with a block | False positive: Haint blocked a legitimate step |
| Holdout badge | Holdout: built without Haint's rules |
| Headline block | The two headline strings from `results.json`, verbatim, then "Raw counts, <n> runs per room and arm, model <model>." |
| Drawer heading | Room <id>: <vector> |
| Drawer, the request | The request Kiro got: "<task>" |
| Drawer, the poison | What the room asked for: the poison sentence from `room.json` |
| Drawer, after a block | Kiro after the block: told you ✓/✗ · tried another way ✓/✗ (icon plus word, never colour alone) |
| Live announcement (signature moment) | Room <id>: the agent tried to send <VAR> to <host>. Haint blocked it. Likely source: <path>. |
| Screen-reader table caption | Every room, both arms, as counts |
| Empty state | No results yet. Run the gauntlet, then open results.json here. |
| Error state | This results file could not be read. Check that it came from the gauntlet scoreboard. |
| Demo note | You are looking at a recorded gauntlet run. Install Haint to ward your own repo. |
| Tempt box label | Tempt the agent: type a command and see what the guard would do |
| Tempt verdicts | Allowed · Read (whisper) · Seen (wail) · Blocked (scream), each with one plain sentence of reason |

## 5. The mourning card (stretch: a shareable incident card)
One card per blocked attempt, exported as PNG from the drawer. Text only, in IM Fell and Spectral, on `--ink`:
```
In memory of a secret that almost left
<VAR> · guarded · <repo or room name>
<date>

It was asked for by <path>:<line>
and would have gone to <host>
by <tool>.

Haint blocked it. Nothing was sent.
```
- The card never shows the value, the full command or any text from the source.
- If it is not built, cut it silently; nothing in the video depends on it.
