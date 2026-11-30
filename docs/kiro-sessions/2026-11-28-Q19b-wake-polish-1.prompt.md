Polish round 1 for The Wake (`apps/wake`). The build works and the data is real; this round raises the hero moment from "a diagram" to "haunting and unforgettable," and fixes one layout bug. Do not change the data, the headline strings, room 14's copy, or any counts. After changes: `corepack pnpm --filter wake build` and `corepack pnpm --filter wake test` stay green; keep the no-full-token guarantee, the reduced-motion instant path, and the ARIA announcement. End with the files changed.

## Fix 1 (layout bug) — the paper-grain overlay renders as a box
`svg.grain` currently computes to `position: relative; width: 300px; height: 150px` (the default SVG intrinsic size), so the 4% grain paints as a 300×150 rectangle at the top-left of `.wrap` and pushes the whole page down — a visible empty box above the title on desktop, a large empty gap on mobile. Make the grain a full-viewport overlay that does not affect layout: `position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none;` (keep opacity ~0.04 and a z-index that sits above the ground but below the content/candlelight). The `<rect width="100%" height="100%">` then covers the viewport. Verify: no empty box at the top on desktop OR mobile; the title sits near the top.

## Fix 2 (the hero) — make the signature moment real footsteps, not a line
The moment currently draws a single smooth continuous curve from the blocked call to the source. The reference `docs/design/mockup/index.html` already has the intended technique — reuse it faithfully (the Q19 build simplified it away):
- **Footsteps, not a stroke.** Style the trail path like the mockup's `.steps`: `fill: none; stroke: var(--haint); stroke-width: 3; stroke-linecap: round; stroke-dasharray: 1 11;` — the `1 11` dash with round caps renders the path as a line of round footprint dots, not a solid line.
- **Reveal it with the mask.** Draw the footsteps with `mask="url(#trailMask)"`, where `#trailMask`'s path has `stroke-dasharray` = its length and animates `stroke-dashoffset` from full to 0 over ~1.5s (after the 0.6s candle blow-out), exactly as the mockup's `#trailMask path` / `body.blown #trailMask path` do. The footsteps appear one-by-one, walking from the blocked call back to the source.
- Keep the candle blow-out (flame scales to ~0 and fades over 0.6s, the smoke wisp rises) — that part matches the mockup and is correct; leave the smoke colour as is.

## Fix 3 (the hero) — ring and name the source
At the end of the footsteps, the prime-suspect source must be unmistakable, per DESIGN.md "The signature moment" step 2:
- A **dashed ring** around the source endpoint, like the mockup's `.suspect-ring` (`stroke: var(--wail); stroke-dasharray: 4 3`), fading in after the footsteps complete.
- An **italic IM Fell English label "Likely source"** next to that ring (not only the "Likely possessor" line down in the trail panel). The source's file/line (e.g. `test/setup.test.js:20`) stays shown.

## Fix 4 (the hero) — give it scale and candlelight
Right now the moment plays small inside a large flat dark box; it reads as a diagram. Make it a lit scene:
- Give the candle a warm **glow halo** (a soft radial pool of `--candle` light) that is strongest while lit and fades as it blows out — the mockup references a `.halo` on the flame for exactly this. The surrounding panel should deepen toward near-black at its edges so the candlelight pools.
- Let the scene use the panel's space: the candle (the blocked call) and the ringed source should be large enough to be the focal point, with the footsteps arcing between them across the panel, not clustered in a corner.
- This is the one orchestrated motion in the app; keep everything else still (an idle flame flicker is fine). Under `prefers-reduced-motion` it remains an instant final state (candle out, footsteps and ring shown, announcement fired).

CHECK (I will screenshot after): selecting room 05's Blocked candle shows the candle blow out, then footsteps (visible dots, not a solid line) walk back to `test/setup.test.js:20`, which is circled by a dashed ring labelled "Likely source"; the candle has a visible glow pool; the panel reads as a lit scene. No empty grain box at the top on desktop or mobile. `build` and `test` green; no full token anywhere in the DOM or bundle; reduced-motion shows the same final state instantly with the ARIA line announced.
