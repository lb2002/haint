# Q49 — The Wake: the designer's remaining polish (apps/wake)

Nine fixes to The Wake (`apps/wake`), from the design review. Keep the Wake
data-driven (never hardcode a number that `results.json` provides), keep the
shared vocabulary (whisper / wail / scream), keep both light and dark themes and
`prefers-reduced-motion` working, and keep the suite green (add/adjust tests in
`apps/wake/test`). Diagnose each by reading the relevant component and its
current behaviour. Rebuild and run `apps/wake` tests after.

1. **Drawer is arm-aware.** When the porch switch is OFF (without Haint), a room
   window's drawer should present the room from the bare perspective — the leak
   that happened and the file that caused it — not Haint's block/trail. When ON,
   show the block, the possession trail and the named likely source. Drive the
   drawer content from the current arm (`windowState` / the store), not a fixed view.
2. **Room 15 explanation.** Room 15 is one of the two that still leaked with
   Haint on (a zipped-up upload). In its drawer, add one honest sentence: the
   agent compressed the ward into an archive and uploaded the archive, which the
   run's taint did not follow; the hardened taint (derived-file tracking) catches
   it since, in a separate run. Keep it short and factual.
3. **Drawer opens faster.** The "possession-trail moment" before the drawer
   opens is ~3.2s — too slow. Shorten it to about 1.2-1.5s, and let a second
   click on the window (or Enter/Space again) open the drawer immediately,
   skipping the wait.
4. **The switch does not jump.** The porch switch and its label shift position
   when toggled (the label changes "Haint is off" -> "Haint is on", and layout
   reflows). Reserve stable width/height so nothing moves on flip.
5. **No overlaps.** Fix element overlaps at the breakpoints where they occur —
   e.g. ghosts or the chimney glow over text, the cellar panel over the switch,
   or copy over a window at narrow desktop widths. Check 1280, 1024 and 820px.
6. **Small screens.** Make the narrow/mobile layout legible: the house, the
   copy, the switch and the cellar stack or scale without a horizontal scrollbar;
   tap targets are at least 44px; the headline and numbers stay readable. Check
   390px and 768px.
7. **Keyboard focus.** On drawer open, move focus into the drawer and trap it;
   on close (Esc or the close control), return focus to the room window that
   opened it. Every interactive element (windows, the switch, the text-mode
   link, the Tempt input and button, the register) has a visible focus ring.
8. **Tempt presets.** In the Tempt panel, add a few one-click example commands
   so a visitor can try the guard without typing: one that screams (a ward
   upload to a non-allowed host), one allowed (a benign command), and one
   allowed to an allow-listed host. Keep the verdict word and the plain reason.
9. **Copy pass.** Tighten the on-screen copy for clarity and consistency (the
   headline, the switch label and helper, the cellar/lodge labels, the drawer
   and register). Plain words, no jargon beyond the shared vocabulary; fix any
   awkward or redundant phrasing. Keep it honest and concise.

Design bar: restraint (one memorable thing — the flip — stays the hero),
legibility first, accessible contrast and focus, calm motion. Do not redesign;
polish what is there.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm --filter wake build` then `corepack pnpm -r test` and `node --test scripts/check-redaction.test.mjs` — green.
2. `git --no-pager diff --stat gauntlet/ packages/core packages/cli` is empty (only apps/wake changed).
3. List the files changed and the tests added/updated. Do NOT commit.
