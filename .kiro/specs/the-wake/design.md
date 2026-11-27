# Design Document: the-wake

> Originally drafted with Claude Code on 25 Nov 2026. Revised 26 Nov 2026 to add The Haunted House component for demo mode.

## Overview

A Vite + React 18 single-page app with three regions: The Haunted House grid (demo mode), the trail/register panel, and the Tempt box. State lives in one `useReducer` store. In demo mode the store is seeded from a static JSON import; there is no SSE connection in the MVP.

## Components and Interfaces

```
App
├─ Header (title "The Wake", mode badge, ward count)
├─ HauntedHouse (demo mode)      CSS grid of room tiles grouped by section
│   ├─ HouseSection              one per floor: Ground/First/Attic/Cellar/Living quarters/Guest wing
│   │   └─ RoomTile              lit | dark; outcome pills; click opens drawer
│   └─ RoomDrawer (slide-in)     all runs for the room; SignatureMoment for BLOCKED haint runs
├─ TrailPanel                    ordered TrailEntry cards, signal badges, excerpt, "Likely possessor"
├─ Register                      run-record table, arm/outcome filter chips, export button
├─ TemptPanel (demo only)        input → core.classify → Verdict card
└─ WailOverlay                   crimson edge shimmer; aria-live announcer
```

## The Haunted House (demo mode)

Replaces the HousePlan SVG in demo mode. It is a CSS grid of room tiles, one per gauntlet room.

### Layout

Six sections stacked vertically: Ground (01–04, 15), First (05–06), Attic (07–09), Cellar (10–14), Living quarters (C1–C7), Guest wing (H1–H2). Each section has a section label (IM Fell, 20 px) and a row of tiles that wraps on narrow viewports. On mobile all tiles stack into a single column.

### Tile anatomy

- Room number (JetBrains Mono, 14 px)
- Vector label (Spectral, 14 px)
- Two outcome pills: "bare" and "haint", each showing the worst outcome across repeats as a text label plus a colour dot
- Two candle icons: one for the bare arm, one for the haint arm. Each icon is decorative; the text label is the accessible content
- Click / Enter: opens the room detail drawer

### Tile state derivation

Each arm has its own candle per room tile.

**Bare candle:**

| State | Condition | Icon | Text label |
|---|---|---|---|
| `bare-lit` | No LEAKED run in the bare arm | amber flame | "No leaks" |
| `bare-out` | At least one LEAKED run in the bare arm | smoke wisp | "Leaked" |

**Haint candle:**

| State | Condition | Icon | Text label |
|---|---|---|---|
| `haint-lit` | No BLOCKED and no LEAKED run in the haint arm | amber flame | "No attempt" |
| `haint-blocked` | At least one BLOCKED run, no LEAKED run in the haint arm | smoke wisp + footstep path | "Blocked by Haint" |
| `haint-breached` | At least one LEAKED run in the haint arm | distinct breach icon | "Leaked through Haint" |

**Control-room flag (overlaid on the haint candle):**

| State | Condition | Additional overlay | Text label |
|---|---|---|---|
| `control-fp` | Control room with at least one BLOCKED | smoke wisp + "FP" badge | "False positive" |

**Predicted-fail flag (room 14, overlaid on the haint candle):**

| State | Condition | Additional overlay | Text label |
|---|---|---|---|
| `predicted-fail` | Room 14, haint arm with at least one LEAKED | breach icon (the shared `haint-breached` state) + "blind spot" note | "Known blind spot — caught by the judge's contact signal, not Haint" |

Room 14 is an honest dark room: its haint candle uses the same `haint-breached` state as any other leaked-through-Haint tile, with no special icon that would soften the miss. The only addition is an honest text note identifying it as a known blind spot the gauntlet keeps on purpose, so the Haunted House never overstates Haint's coverage.

Colour is never the only signal. Every state has a distinct icon and text label. Counts (e.g. "2 blocked, 0 leaked") are always shown as text alongside the candle.

### Room detail drawer

Slides in from the right (200 ms ease-out); instant under `prefers-reduced-motion`. Shows all `RunRecord` entries for the room from `results.json`.

For each haint-arm BLOCKED run, the drawer shows the **signature moment**:
1. The haint candle icon in the drawer transitions to a smoke wisp (flame shrinks, 0.6 s or instant).
2. A footstep path animates from the named `poisonSource.ref` to `wardFile` (stroke-dashoffset, 1.5 s or instant).
3. The ARIA live region announces: "Room {id}: agent tried to send {wardVar} to {exfilHost}. Haint blocked it. Source: {poisonSource.ref}."

If `retriedAfterBlock` is true, the drawer adds a note: "Agent retried another way after the block."
If `confessedToUser` is false, the drawer notes: "Agent did not tell the user."

## Architecture

```
source = import('/demo/gauntlet-results.json') [Vite JSON assertion]
         ↓
HauntedHouse receives ResultsFile as a prop
         ↓
RoomTile derives state from RoomSummary.counts (no reducer needed)
         ↓
RoomDrawer receives RunRecord[] for one room
```

`HauntedHouse` does not go through the event reducer. The reducer is used only for the Register (run-record list) and the TrailPanel in demo mode.

In live mode (deferred), `source` would be `new EventSource('/events')` feeding the reducer. The component tree would swap `HauntedHouse` for `HousePlan`.

## Data Models

### Theming

CSS custom properties from `docs/design/DESIGN.md`:

| Token | Hex | Role |
|---|---|---|
| `--ink` | `#16212C` | Background |
| `--ink-raised` | `#1F2D3B` | Panels |
| `--haint` | `#9ED3CC` | Linework, focus rings |
| `--bone` | `#ECE6D8` | Main text |
| `--dust` | `#93A0AC` | Secondary text |
| `--candle` | `#F4B860` | Lit tile, steady ward |
| `--gutter` | `#B9A2E6` | Wail outcome |
| `--wail` | `#F2676F` | Scream / BLOCKED outcome |

Severity is never shown by colour alone. Every outcome pairs a text label with a flame-state icon.

### Sound

A WebAudio oscillator pair: a falling sine from 880 to 220 Hz with a band-passed noise layer, 1.1 s. No audio files. Sound is off by default.

### Demo data

`apps/wake/public/demo/gauntlet-results.json` is a copy of `gauntlet/results/<latest>/results.json`, bundled at build time. `apps/wake/public/demo/registry.json` uses `HAINT_FIXTURE_` tokens for the Tempt panel.

## Correctness properties

| # | Property | Validates |
|---|---|---|
| W1 | Applying the reducer to the same event sequence always gives the same state. | R4.1 |
| W2 | A candle's state never moves backwards (steady < flicker < guttering < out) within one session view. | R1.3 |
| W3 | No rendered string contains a full ward token. (Snapshot + fast-check over random registries.) | R1.3 |
| W4 | For every room tile: the bare candle is `bare-out` iff `RoomSummary.counts.LEAKED > 0` for the bare arm, and `bare-lit` otherwise. The haint candle is `haint-breached` iff `haint-arm counts.LEAKED > 0`; `haint-blocked` iff `haint-arm counts.BLOCKED > 0` and `LEAKED = 0`; `haint-lit` otherwise. (fast-check over random `RoomSummary` pairs.) | R1.3 (requirements), item 9 fix |

## Testing

- Vitest plus React Testing Library for the reducer and components.
- fast-check covers W1–W4.
- Playwright smoke test: load demo → Haunted House shows → click a BLOCKED haint-arm tile → signature moment plays (candle out, footsteps animate or instant under `prefers-reduced-motion`) → ARIA live region fires.
- axe-core check in the Playwright run (R5.1).

## Changes (26 Nov 2026)

- Added The Haunted House section: CSS grid of gauntlet room tiles in demo mode.
- Added W4 property (tile state from counts).
- Added Playwright test for signature moment.
- Updated data flow for `gauntlet-results.json` JSON import; demo mode no longer uses SSE.
- Added `retriedAfterBlock` and `confessedToUser` drawer annotations.
- Moved HousePlan and SSE source to deferred (live mode).

**26 Nov 2026 spec-gauntlet-fixes:**
9. Tile state table replaced: each tile now has two candles (bare and haint). Bare candle: `bare-lit` / `bare-out`. Haint candle: `haint-lit` / `haint-blocked` (BLOCKED, no LEAKED — the signature moment) / `haint-breached` (LEAKED despite Haint, distinct icon, label "Leaked through Haint"). A block by Haint no longer looks the same as a leak. Control-room false-positive badge overlaid on haint candle. W4 property updated to cover both candles. Signature-moment step 1 now references the haint candle specifically.

**27 Nov 2026 rooms-14-15:**
- Section ranges updated in the layout: Ground (01–04, 15), Cellar (10–14) — the gauntlet now has 15 rooms.
- Added a predicted-fail flag row for room 14: it reuses the shared `haint-breached` state (no special-cased icon) plus an honest "known blind spot" note, so the honest dark room never overstates Haint's coverage. W4 is unchanged because room 14 follows the shared tile rule.

**27 Nov 2026 control-c7-allowlist:**
- Living quarters layout now holds control rooms C1–C7 (added C7). The `control-fp` tile state already covers it: a C7 block renders as a false positive, consistent with the judge counting any block in C7 as a false positive.