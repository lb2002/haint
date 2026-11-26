# Design Document: the-wake

> DRAFT written with Claude Code on 25 Nov 2026. The visual source of truth is `DESIGN.md`. The layout reference is `mockup/index.html`, a static mock and not app code.

## Overview
A Vite + React 18 single-page app with three regions: the house plan (SVG), the trail panel, and the register. State lives in one `useReducer` store that is fed either by SSE (live mode) or by a replay clock (demo mode). There is no router: a single screen, with a drawer for haunting details.

## Components
```
App
├─ Header (title "The Wake", mode badge, sound toggle, ward count, last-haunting time)
├─ HousePlan (SVG)          rooms from top-level folders; Candle per ward; Footsteps overlay
│   ├─ Room
│   ├─ Candle               states: steady | flicker | guttering | out ; accessible <title>/<desc>
│   └─ Footsteps            path between room centroids in trail order; animated dash unless reduced-motion
├─ TrailPanel               ordered TrailEntry cards, signal badges, excerpt highlight, "Likely possessor"
├─ Register                 table (semantic <table>), severity filter chips, export button
├─ TemptPanel (demo only)   input → core.classify → Verdict card
├─ ReplayControls (demo)    play/pause, 1x/4x, scrubber
├─ WailOverlay              crimson edge shimmer; aria-live="assertive" announcer
└─ Toasts                   "Haint stumbled" for guard_error
```

## Data flow
- `source = live ? new EventSource('/events') : replay(drillLog, speed)`. Each source emits `HaintEvent`.
- The reducer derives three things: `candles: Map<wardId, CandleState>`, `hauntings: Haunting[]` and `selectedHauntingId`.
- The layout of the house plan is computed once from the registry. Rooms use a squarified treemap over top-level folders, with ward counts as weights. The layout is deterministic, so it does not jump between reloads.

## Theming
- CSS custom properties come from DESIGN.md: `--ink`, `--ink-raised`, `--haint`, `--bone`, `--dust`, `--candle`, `--gutter`, `--wail`.
- There is a dark theme only, which is on brand. A high-contrast variant can be toggled.
- Fonts:
  - IM Fell English: display only, 28 px and up
  - Spectral: body
  - JetBrains Mono: commands, paths and code
- Self-host the fonts in production builds.

## Sound
- A WebAudio oscillator pair: a falling sine from 880 to 220 Hz with a band-passed noise layer, lasting 1.1 s.
- No audio files, so there are no copyright issues.

## Demo data
- `public/demo/drill-1.jsonl` is recorded from the real drill (haint-core task 8.2). `public/demo/registry.json` uses `HAINT_FIXTURE_` tokens.

## Correctness properties

| # | Property | Validates |
|---|---|---|
| W1 | Applying the reducer to the same event sequence always gives the same state. Replay at 4x gives the same final state as replay at 1x. | R5.1 |
| W2 | A candle's state never moves backwards (steady < flicker < guttering < out) within one session view | R1.2 |
| W3 | No rendered string contains a full ward token (snapshot test plus fast-check over random registries) | R1.3 |

## Testing
- Vitest plus React Testing Library for the reducer and components. fast-check covers W1–W3.
- Playwright smoke test: load demo → replay → scream overlay appears → trail lists the prime suspect.
- axe-core check in the Playwright run (R6.1).
