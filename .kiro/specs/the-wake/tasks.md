# Implementation Plan: the-wake

> DRAFT written with Claude Code on 25 Nov 2026. Regenerate or refine it in Kiro.

- [ ] 1. Scaffold `apps/wake`: Vite, React, TypeScript, `theme.css` with the DESIGN.md tokens, fonts, and the dependency on `@haint/core`.
  - _Requirements: 6.1_
- [ ] 2. Event store
  - [ ] 2.1 The `HaintEvent` types (shared with core), the reducer, and the derived candle states.
    - _Requirements: 1.2, 4.1_
  - [ ]* 2.2 Property tests W1 and W2.
    - _Requirements: 1.2, 5.1_
- [ ] 3. House plan
  - [ ] 3.1 Deterministic treemap layout of rooms. Room and Candle SVG components with all four states, plus accessible titles.
    - _Requirements: 1.1, 1.2, 1.3_
  - [ ] 3.2 Footsteps overlay for the selected haunting, with a reduced-motion fallback.
    - _Requirements: 3.1, 2.4_
- [ ] 4. Panels
  - [ ] 4.1 TrailPanel: signal badges, excerpt highlight and the "Likely possessor" label.
    - _Requirements: 3.2, 3.3, 3.4_
  - [ ] 4.2 Register: filters, plus export that calls the core report renderer.
    - _Requirements: 4.1, 4.2, 4.3_
- [ ] 5. Live mode
  - [ ] 5.1 `haint serve`: serve `dist/` and SSE on 127.0.0.1, tailing `events.jsonl`. This lives in the cli package.
    - _Requirements: 2.1_
  - [ ] 5.2 WailOverlay, the ARIA live announcer, and the optional WebAudio wail.
    - _Requirements: 2.2, 2.3, 2.4_
- [ ] 6. Demo mode
  - [ ] 6.1 Replay source and ReplayControls (1x/4x, scrubber).
    - _Requirements: 5.1_
  - [ ] 6.2 TemptPanel using in-browser `classify`, plus the "recorded drill" note and repo link.
    - _Requirements: 5.2, 5.3, 5.4_
- [ ] 7. Quality
  - [ ]* 7.1 Property test W3 (no token rendered).
    - _Requirements: 1.3_
  - [ ] 7.2 Playwright smoke test plus axe. Responsive layout at 360 px. Check the bundle budget.
    - _Requirements: 6.1, 6.2, 6.3_
- [ ] 8. Deploy the demo build to Cloudflare Pages or Vercel. Put the URL in the README and on Devpost.
  - _Requirements: 5.4_
