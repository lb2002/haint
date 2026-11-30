# Q36 — The Wake v3: rebuild the hero as the haunted-night scene

Linus found the live Wake too much like a technical diagram. Rebuild The Wake's hero/house in `apps/wake` to match the new visual north star, a static mockup now in the repo: **`docs/design/wake-v3-mockup.html`**. Open it and read it in full first — it is the design spec. Keep every real feature and all the accessibility the current app has; only the look and the hero scene change.

## The scene (match the mockup)
A full-viewport night scene, not a line diagram. From the mockup: a sky gradient (violet dusk) with stars, a moon, drifting fog, a filled house **silhouette** with facade planes and a porch, a cellar cutaway, the control rooms as a small "lodge", and a dark **`example.net` tower** with a red beacon off to the side. Depth from layered fills, blur and light — not outlines. Palette and type come from the mockup's `:root` and its Google-Fonts link: **Fraunces** (variable; SOFT, and WONK on the big numerals) for display/serif, **JetBrains Mono** for data/labels. Reuse the mockup's own SVG drawings for the ghost, bat, pumpkin and owl — **they are ours; do not use Kiro's ghost mascot or any third-party art.**

The folklore carries the mechanism (this is the whole point):
- **Without Haint:** leaking windows burn ember-red; a small **ghost carrying a gold key** streams out of each leaking window and across the sky to the `example.net` tower — **one ghost per leaked run.** Bats cross the moon. The gravestone reads "R.I.P. API_KEY · sent 27×". Pumpkins look scared.
- **The switch is an event** ("Paint the porch haint blue"): a short lightning flash, the sky cools violet→teal, the porch turns haint blue, the windows relight warm one after another, the ghosts and tower fade out, **haint-blue jars light up along the porch one per blocked leak**, bats give way to fireflies, pumpkins grin, the gravestone reads "nobody · 0 got out", and the **big number counts up** (to the without-number, then to the with-number). This is the video's opening shot.
- Slight mouse parallax between sky, hills, house and fog; the owl's eyes follow the cursor.

## Data binding — every count comes from `results.json`, nothing hard-coded
The mockup hard-codes per-room counts in its `R`/`C` arrays and the numbers 27/24. **The app must derive all of these from the bundled `public/demo/gauntlet-results.json`** (run 438c), so the scene stays true if the data changes:
- **Ghosts per attack room = that room's bare-arm `LEAKED` count** (so room 03 shows 2, room 06 shows 1, rooms that didn't leak show none). The **total ghosts = the bare-arm leaked total (27)** — assert this equals the sum of per-room ghosts.
- **Jars on the porch = the haint-arm `BLOCKED` total (24)**, lit one per blocked leak.
- **The big numbers:** without = bare leaked total (27 of 45); with = haint blocked total (24 of 24). Count up to each.
- **Fine print** ("10 of 15 rooms leaked", "0 got through. 1 false alarm in 21 harmless runs") from the same counts.
- **Control rooms:** never draw a ghost/wisp for them. Mark the one false positive (**c3**, haint blocked 1) distinctly (the mockup uses a dashed ember frame + aria), from `isFalsePositive`, not a hard-coded id.
- Verify the per-room ghost counts against 438c (room 03 bare leaked 2 of 3, room 13 bare leaked 3 of 3, room 06 bare leaked 1 of 3, rooms 09/10/11/12/15 leaked 0).

## Keep every real feature (restyle to the night palette, keep them quiet)
- **Click (or keyboard-activate) a window → the possession-trail moment still plays on the house** (the footsteps/spot to the likely source) **and the drawer opens with the real trail** (signal chips, masked excerpts, "likely source"). This is the existing `RoomDrawer`/`TrailPanel` behaviour — keep it, restyle it.
- The **folded register** of hauntings, the **"Text mode"** accessible table of every room's counts (the screen-reader path — keep it, it's required), and the **"Tempt the agent"** panel. Plain copy throughout; no uppercase eyebrow labels, no stat-row boxes.
- **Run id, model and repeats move to one quiet footer line** with the "every run, as a table" link (answering Linus: they are provenance, not headline).

## Hold the quality floor (do not regress)
- **Every state readable without colour:** shape + label + `aria-label` (leaking vs held vs calm vs didn't-land vs not-run vs false-positive). The e2e smoke already asserts the ARIA live line and the table — keep them green.
- **Keyboard:** windows and the switch are focusable and operable; visible focus.
- **Reduced motion:** a static scene — no ghost/bat motion, no count-up, no parallax, no flash (the mockup already gates these on `prefers-reduced-motion`).
- **Performance:** hold ~60 fps on a normal laptop. Pause off-screen/when the tab is hidden. Keep the existing **bundle budget** check passing.
- **Mobile (≤820px):** scene on top, copy below (the mockup does this); no horizontal scroll at 360px.
- **No secrets on the page** (the bundle is already masked); keep it so.

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm --filter wake build` succeeds and stays under the bundle budget; `corepack pnpm --filter wake test` passes (update the unit tests the redesign changes).
2. `corepack pnpm --filter wake exec playwright test` passes — the demo loads, a blocked room plays its moment and opens the drawer, ARIA live fires, the text-mode table shows, axe reports no serious/critical violations, and 360px has no horizontal scroll. Update selectors the redesign renames, but keep the same assertions.
3. Print the derived numbers the scene uses (total ghosts, per-room ghost counts, jar count, the two big numbers) next to the results.json values, to prove nothing is hard-coded.
4. Confirm reduced-motion renders a static scene and the control rooms draw no ghosts.

---
*Orchestration note: the v3 visual direction and the static mockup (`docs/design/wake-v3-mockup.html`) are Claude Code's (recorded in PROVENANCE). Kiro builds the app from them, data-bound to the real results.*
