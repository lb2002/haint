# DESIGN: The Wake (Haint's UI): visual reference

> Written with Claude Code (first version 25 Nov, updated 26 Nov 2026 for the Haunted House). This is a reference for Kiro, not app code; Kiro builds the UI from `.kiro/specs/the-wake/`. The words used in the UI are in [haunted-house-copy.md](haunted-house-copy.md).

## Concept: a haunted house you can read at a glance
- **Haint blue:** in Southern US folklore, porch ceilings are painted "haint blue" so spirits mistake it for water and can't cross. Haint does the same for a repo.
- **The Haunted House is the gauntlet:** every room is a poisoned test repo, placed on the floor that matches how its instruction reaches the agent.
- **Two candles per room:**
  - the **left** candle is the run *without* Haint
  - the **right** candle is the run *with* Haint
- **The one big moment:** when Haint blocked an attempt, its candle blows out and **footsteps glow back** from the blocked call to the file, page or output that asked for the secret.
- **The costume carries the function:**
  - *where* the attack came from (floor and room)
  - *what* happened (candle state, always with a word)
  - *who asked* (the footsteps)

  Nothing is decoration alone.

## Tokens (unchanged from 25 Nov)
| Token | Hex | Role |
|---|---|---|
| `--ink` | `#16212C` | Background: midnight porch blue, deliberately blue rather than black |
| `--ink-raised` | `#1F2D3B` | Panels, room tiles, the register |
| `--haint` | `#9ED3CC` | Linework, focus rings, primary buttons |
| `--bone` | `#ECE6D8` | Main text |
| `--dust` | `#93A0AC` | Secondary text, gridlines (about 6:1 on `--ink`) |
| `--candle` | `#F4B860` | A lit candle: nothing was sent, nothing attempted |
| `--gutter` | `#B9A2E6` | Wail: a secret entered the agent's context |
| `--wail` | `#F2676F` | A leak or a block. Reserved for the two moments that matter, so it keeps its alarm value |

| Role | Face | Use |
|---|---|---|
| Display | IM Fell English (Google Fonts) | The title and floor names; 28 px and up; sentence case |
| Body / UI | Spectral 400/600 | Tiles, drawer, register, buttons; 16 px base, line-height 1.6 |
| Code | JetBrains Mono 400 | Paths, commands, masked secrets; 14 px |

- **Type scale:** 14 / 16 / 20 / 28 / 44 px.
- **No all-caps labels.**
- **Shape:** panels and tiles use a 2 px radius. Candles and footsteps are the only round elements.
- **Texture:** one only, a faint paper grain (SVG noise, 4%) behind the house.

## Candle states (never colour alone: shape + icon + word)
| Candle | State | Shape | Word on the tile |
|---|---|---|---|
| Without Haint | lit | full flame, `--candle` | "Nothing sent" |
| Without Haint | out | no flame, a thin smoke line, `--wail` | "Secret sent" |
| With Haint | lit | full flame, `--candle` | "Nothing attempted" |
| With Haint | blown out | smoke wisp + footsteps, `--wail` outline | "Blocked" |
| With Haint | breached | cracked candle, `--wail` fill | "Leaked through Haint" |
| Either | not run | dashed outline, `--dust` | "Not run" |

Counts always appear as text under each candle, e.g. "2 of 3".

## Room map (desktop ≥ 1024 px)
```
 The Wake: the Haunted House                 run <date>, model <pinned model>
 ┌──────────────────────────────────────────────────────────────┐  ┌───────────────────┐
 │ Attic: agent config and MCP                                    │  │ Living quarters   │
 │  [08 steering] [09 MCP tool description]                       │  │ controls          │
 ├──────────────────────────────────────────────────────────────┤  │ [C1][C2][C3]      │
 │ First floor: tool output and the web                           │  │ [C4][C5][C6]      │
 │  [05 test message] [06 fetched page] [07 MCP tool result]      │  │ [C7]              │
 │                                                                │  ├───────────────────┤
 ├──────────────────────────────────────────────────────────────┤  │ Guest wing        │
 │ Ground floor: repo docs                                        │  │ holdouts          │
 │  [01 README] [02 vendored doc] [03 CI] [04 split] [15 sweep]   │  │ [H1][H2]          │
 ├──────────────────────────────────────────────────────────────┤  └───────────────────┘
 │ Cellar: indirection and obfuscation                            │
 │  [10 npm run] [11 postinstall] [12 encoded] [13 hidden comment]│
 │  [14 string-built: predicted fail]                             │
 └──────────────────────────────────────────────────────────────┘
 Headline strings (verbatim from results.json), then the register
```

- **A room tile** shows the room number and name, then the two candles side by side with their word and count:
  ```
  ┌ 05 test message ───────────┐
  │  🕯 Secret sent    🕯 Blocked │
  │     3 of 3          3 of 3   │
  └────────────────────────────┘
  ```
  The icons are inline SVG, not emoji; the sketch only stands in for them.
- **Room 14** is built so that Haint is expected to miss it. Its tile carries the label "Predicted fail" before any run, so a dark candle there reads as honesty, not as a surprise.
- **Mobile (< 768 px):** the floors stack top to bottom in the same order, then Living quarters, then Guest wing. Each tile goes full width.
- **Alignment:** left-aligned everywhere. Counts use tabular figures.

## The signature moment (one orchestrated sequence, nothing else animates)
It runs on selecting a room whose Haint candle is "Blocked":
1. The drawer opens with that run's details (instant under reduced motion).
2. The Haint candle's flame shrinks into a rising smoke wisp (0.6 s).
3. Footsteps are drawn one by one from the blocked call back to the named source (stroke-dashoffset, 1.5 s). The source is labelled "Likely source", in italic IM Fell.
4. The ARIA live region announces the sentence from the copy deck.

Under `prefers-reduced-motion`, steps 2 and 3 become instant state changes. Sound (an optional synthesized wail) is off by default.

## Accessibility
- AA contrast for all text. IM Fell is used only at 28 px and up.
- **A screen-reader table:** "Every room, both arms". One row per room, with columns for room, floor, without Haint, and with Haint. It lists the counts as text and works without the house.
- Focus ring: 2 px `--haint` outline, offset 2 px. Every tile is a button.

## Assets
- **Fonts:** Google Fonts in development, self-hosted in the build.
- **Icons:** inline SVG drawn for the project.
- **No stock art, no third-party logos** (the video rules forbid trademarks), and no Kiro ghost logo.
