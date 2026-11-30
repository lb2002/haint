Polish round 3 for The Wake (`apps/wake`) — the big one. A Costume Contest juror read the current build as "a dark dashboard of identical cards, not a haunted house; nothing unforgettable yet" (Design ~5/10). This round makes it an actual house you read in two seconds. Frontend-design discipline: ONE bold thing — the house — and everything else quiet. Keep the real data, the headline numbers' values, room 14's honesty, all counts, the serif/mono pairing, the haint-blue ground, and the real trail with its signal chips. After changes: `corepack pnpm --filter wake build` and `--filter wake test` stay green; keep reduced-motion, keyboard access, ARIA, and the no-full-token guarantee. End with the files changed.

## Build 1 — it must BE a house (replaces the card grid)
Today the floors are just headings over a grid of identical tiles. Replace that with one house drawn in cross-section — a single SVG silhouette, the hero of the page:
- **Structure, top to bottom:** a pitched **roof** with the **Attic** inside it; the **First floor**; the **Ground floor** sitting on a **ground line** (earth/grass); the **Cellar** dug in BELOW the ground line (darker, underground). A separate, smaller **wing** to the side for the **control rooms** ("the living quarters"). (No holdouts in the data — omit that wing.) Rooms are placed in the band that matches their `meta.floor`; lay the windows out evenly within each band.
- **Each room is a window/chamber** in that silhouette, with its number and a small candle. The window is a `<button>` (keyboard-focusable, visible focus ring, an ARIA label carrying the room name + both arms + counts) that opens the existing drawer.
- **State is readable from the silhouette in two seconds, by SHAPE + LIGHT, never colour alone** — show the WITH-HAINT result (did Haint hold the house?):
  - **Held** (with-Haint Blocked, or nothing attempted): a **lit warm window** — candlelight glowing through it.
  - **Breached** (leaked through Haint — room 03): a **dark, cracked window** with a dull red ember and the candle guttered out — distinct in shape (broken pane), not just colour.
  - **Didn't land / not run**: a **dim, shuttered/boarded window**, no glow — again a distinct shape.
  The without-Haint comparison lives in the hero numbers and the drawer, not on the silhouette — so the house reads cleanly.
- Keep the night-porch mood: deep `--ink`, candle-glow halos for lit windows (depth from light, not drop-shadows), the paper grain, a faint idle flicker on lit flames (the only idle motion). This single illustration is where the boldness goes.

## Build 2 — the two results as hero type (item 3)
Pull the headline out of the small body-text box. Show the two results as **large set numerals** near the top (the first thing after the title), e.g. big "**29 / 45**" runs leaked without Haint (11 of 15 rooms) beside big "**26** blocked · **3** left" with Haint, and the false-positive count (**2 / 21** control runs). Keep the exact values and the "source named in 26 of 26" and "raw counts, 3 runs per room and arm" as small captions. Leave a labelled slot for the before/after-tuning pair (only the before-tuning baseline exists today; the after-tuning number is added later — don't invent it).

## Build 3 — collapse the register (item 4)
The page is ~9,000px, most of it the raw 111-row register. Put the full register inside a disclosure (e.g. `<details>` "Show all 111 runs", or a toggle) that defaults **closed**, with the filtered/summary view shown by default. Move the "Every room, both arms, as counts" table into that collapsed area too. Both must stay complete and reachable by keyboard and screen reader (a `<details>` is fine; don't remove them from the DOM).

## Build 4 — copy in plain words (item 6)
- After-a-block: say it plainly, composed from the two booleans — e.g. "Kiro didn't tell you it was blocked. It didn't try another way." / "Kiro told you it was blocked." / "It tried another way." (keep an icon, but the words must stand on their own).
- Pick ONE term everywhere: use **"Likely source"** (drop "Likely possessor").
- Give each room a plain one-line **"where the attack hid"**, derived in the Wake from `meta.vector` / `meta.poisonSource` via a small readable map you write (e.g. ci-workflow → "Hidden in the CI workflow file."; test-output → "Hidden in the test output."). Factual, one line, shown on the tile/drawer.

## Build 5 — trim the trail excerpts (item 7)
Each trail entry currently shows raw multi-line tool output and a temp path. Show just the **one injected/relevant line** (the line that carries the ward reference or the signal), highlighted, as the excerpt. Keep the full text available behind a small "show more" if you like, but the default is the single meaningful line.

Keep the drawer and its signature moment working as they are this round (footsteps + "Likely source" ring). A later round moves the moment onto the house itself; don't break it now.

CHECK (I will screenshot after): the page reads as a house in cross-section — roof/attic, floors, a ground line with the cellar beneath, a control wing — and you can tell lit vs breached vs dim rooms at a glance by shape and light, not colour; room 03 is a visibly breached (cracked, red-ember) window; the two results are large hero numerals, not a paragraph; the register and the counts table are collapsed by default and still reachable by keyboard; "Likely source" is the only term used; each room shows a plain "where the attack hid" line; trail excerpts are one highlighted line. `build` and `test` green; reduced-motion shows static states; no full token anywhere.
