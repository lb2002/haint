# Q55 — deep links in the Wake (?view= and ?room=)

Make The Wake shareable: a URL can select the arm and open a room, and interacting updates
the URL so a visitor can copy a link to exactly what they are looking at. This is an
`apps/wake` change only.

CRITICAL — edit with `str_replace`/`fs_write` only. `HAINT_ALLOW_SELF_WRITES=1` is set and
expected. Build/test the wake package freely. Do NOT change `packages/`, `gauntlet/`, the
rooms, the judge or the detector — run 438c is unaffected.

## Do this
- On load, read the query string:
  - `?view=haint` or `?view=bare` sets the porch switch / arm to that state (default stays
    the current default when absent or unrecognised).
  - `?room=<id>` (e.g. `?room=05-test-output` or `?room=05`) opens that room's
    possession-trail drawer for the current arm; an unknown id is ignored (no error).
- On interaction, keep the URL in step with `history.replaceState` (no new history entries,
  no reload): flipping the switch updates `?view=`; opening or closing a room updates/removes
  `?room=`. Parse and build the query in one small helper.
- Accessibility + reduced motion unchanged; the hero flip stays the signature moment; no
  layout shift from reading the query. If `?view=haint` is deep-linked, do not auto-play the
  blow-out moment on load (respect reduced motion and avoid a jarring auto-animation) — just
  render the resting "with Haint" state; the moment still plays on a user flip.

## Tests (apps/wake/test)
- `?view=haint` loads with Haint on (the with-Haint state), `?view=bare` with it off.
- `?room=05-test-output` (and the short `?room=05`) opens room 05's drawer on load.
- Flipping the switch sets `?view=`; opening a room sets `?room=`; closing it removes `?room=`.
- An unknown `?room=` / `?view=` value is ignored without throwing.

## CHECK (log in ../prompt-queue/PROMPT-QUEUE.md; STOP on failure)
1. `corepack pnpm --filter wake build && corepack pnpm -r test && node --test scripts/check-redaction.test.mjs` green, with the new deep-link tests.
2. `git --no-pager diff --stat` shows only `apps/wake/**` changed (no packages/core, packages/cli, gauntlet, rooms, judge).
3. List the files changed and the tests added. Do NOT commit.
