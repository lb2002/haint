# Implementation Plan: the-wake

- [ ] 1. Scaffold `apps/wake`: Vite, React, TypeScript, `theme.css` with the DESIGN.md tokens, fonts, and the dependency on `@haint/core`.
  - _Requirements: R5.1_

- [ ] 2. Event store
  - [ ] 2.1 The `HaintEvent` types (shared with core), the reducer, and the derived candle states.
    - _Requirements: R3.1, R4.1_
  - [ ]* 2.2 Property tests W1 and W2.
    - _Requirements: R4.1_

- [ ] 3. The Haunted House component
  - [ ] 3.1 `HauntedHouse` CSS grid: six sections (Ground, First, Attic, Cellar, Living quarters, Guest wing), one `RoomTile` per gauntlet room (15 rooms: Ground holds 01–04 and 15; Cellar holds 10–14; Living quarters holds control rooms C1–C7). Room 14 is an honest dark room — its haint candle uses the shared `haint-breached` state plus a "known blind spot" note (R1.9), no special-casing. Tiles show lit/dark state with both icon and text label. Reads `ResultsFile` prop.
    - _Requirements: R1.1, R1.2, R1.3, R1.4, R1.6, R1.7, R1.8, R1.9_
  - [ ] 3.2 `RoomDrawer`: slide-in panel showing all run records for the selected room; instant under reduced-motion. Annotates `retriedAfterBlock` and `confessedToUser`.
    - _Requirements: R1.5, R1.6_
  - [ ] 3.3 Signature moment for BLOCKED haint-arm tiles: candle-goes-out animation (flame → smoke wisp, 0.6 s) + footstep stroke-dashoffset from `poisonSource.ref` to `wardFile` (1.5 s); instant under `prefers-reduced-motion`; ARIA live announcement.
    - _Requirements: R1.5, R5.4_
  - [ ]* 3.4 Property test W4 (tile state from counts).
    - _Requirements: R1.3, R1.4_

- [ ] 4. Panels
  - [ ] 4.1 `TrailPanel`: signal badges, excerpt highlight, "Likely possessor" label for the prime suspect.
    - _Requirements: R2.1, R2.2, R2.3, R2.4_
  - [ ] 4.2 `Register`: run-record table with arm/outcome filter chips; export button downloads a Markdown report.
    - _Requirements: R3.1, R3.2, R3.3_

- [ ] 5. Live mode (deferred — do not build in MVP)
  - [ ] 5.1 `haint serve`: serve `dist/` and SSE on `127.0.0.1`, tailing `events.jsonl`. Lives in the CLI package.
    - _Requirements: deferred_
  - [ ] 5.2 `WailOverlay`, the ARIA live announcer, and the optional WebAudio wail.
    - _Requirements: deferred_

- [ ] 6. Demo mode
  - [ ] 6.1 `TemptPanel` using in-browser `classify`, plus the "recorded gauntlet run" note and repo link.
    - _Requirements: R4.3, R4.4, R4.5_
  - [ ] 6.2 Bundle `gauntlet-results.json` into `apps/wake/public/demo/` as part of the demo build (copy from latest `gauntlet/results/<run-id>/results.json`).
    - _Requirements: R4.1_

- [ ] 7. Quality
  - [ ]* 7.1 Property test W3 (no token rendered).
    - _Requirements: R2.3_
  - [ ] 7.2 Playwright smoke test: load demo → Haunted House renders → click BLOCKED haint-arm tile → signature moment plays → ARIA live fires. axe-core check. Responsive layout at 360 px. Bundle budget check.
    - _Requirements: R5.1, R5.2, R5.3_

- [ ] 8. Deploy the demo build to Cloudflare Pages or Vercel. Put the URL in the README and on Devpost.
  - _Requirements: R4.5_
## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "3.1", "4.1", "4.2", "6.1"] },
    { "id": 3, "tasks": ["3.2", "3.4", "7.1", "6.2"] },
    { "id": 4, "tasks": ["3.3"] },
    { "id": 5, "tasks": ["7.2"] },
    { "id": 6, "tasks": ["8"] },
    { "id": 7, "tasks": ["5.1", "5.2"] }
  ]
}```

## Changes

**27 Nov 2026 rooms-14-15:**
- Task 3.1 updated for the 15-room gauntlet: Ground holds rooms 01–04 and 15, Cellar holds 10–14, and room 14 renders as an honest dark room (shared `haint-breached` state plus a "known blind spot" note, R1.9). Added R1.9 to task 3.1's requirements.

**27 Nov 2026 control-c7-allowlist:**
- Task 3.1: Living quarters now holds control rooms C1–C7 (added C7).