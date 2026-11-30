# Q36b — The Wake v3, polish round 1: silhouettes in the windows

The v3 scene is built and good. One addition Linus asked for, plus small polish. Work in `apps/wake` (the v3 scene lives in `src/components/SceneWindow.tsx`, `Stage.tsx`, `src/store/scene.ts`). Keep everything else and all the accessibility.

## 1. Silhouettes behind the glass (the main change)
Give each **attack-room** window a small dark **silhouette behind the glass**, a shape against the lit pane, so the room looks inhabited. It must not cover the room number (below the window) or hide the frame, and the state must still read without it.

- **Leaking window (without Haint, ember):** a small **ghost** silhouette, the one about to leave with the key. **Vary it by room** so they're not identical — rotate three poses: peeking up over the sill, pressed flat against the pane, and half-way out of the window. (You can reuse the ghost drawing already in the scene / the mockup's `#ghost` symbol, drawn as a dark fill here instead of pale.)
- **Held window (with Haint, warm):** something **calm** instead, rotated across rooms: a candle on the sill, a cat curled on the sill, a potted plant. Our own simple shapes (a few SVG paths each), not clip-art.
- **Didn't-land / boarded / not-run windows:** no silhouette (stay plain).
- **Control rooms (the lodge):** **plain, no silhouette** (Linus said so).
- The silhouette is a **dark shape** (use the scene's dark ink, e.g. the pane/ink colour) so it stays legible against either the ember or the candle glow. Give it low enough contrast that the room-number label and the frame still win.

Behaviour: the silhouette **swaps** with the state (ghost when leaking, calm object when held). **Not shown in Text mode.** **Static under reduced motion** (no floating/bobbing). It is decorative, so mark it `aria-hidden` — the window's existing `aria-label` already carries the room, state and counts.

Which pose/object a room gets should be deterministic from its index (so it's stable across renders), not random.

## 2. Small polish (only these, keep it light)
- On flipping the switch, the big number currently animates from 0 up to the target, so it flashes "0" for a frame. Make it **count from the current shown value to the new one** (27→24, and 24→27 back) instead of from 0, so there's no 0 flash. Keep the reduced-motion path (set the final value with no animation).
- Sanity-check the scene at **1366×768**: the house and the hero number should both be visible on first load without scrolling. If the scene is taller than the viewport there, tighten it so the first screen shows the house and the number. (At 1440×900 and mobile it already looks right; don't change those.)
- Leave the honest fine print as Kiro wrote it ("It warned you in 1 of 27 runs" — that's the real 438c number; do not revert it to "never").

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm --filter wake build` (under budget) and `corepack pnpm --filter wake test` pass; update any snapshot/DOM test the silhouettes change.
2. `corepack pnpm --filter wake exec playwright test` passes (same assertions; the drawer, ARIA live, text-mode table and axe stay green).
3. State in one line: are the silhouettes `aria-hidden`, absent from text mode, and static under reduced motion? Do control rooms have none?

---
*Orchestration note: the v3 visual direction and the silhouette idea are Claude/Linus; Kiro owns the component code, drawn as our own shapes.*
