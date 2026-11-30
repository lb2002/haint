# Q38 — A crawlable static fallback for The Wake (for text / AI judges)

The Wake is a client-rendered React SPA: `apps/wake/index.html` is a bare shell (`<div id="root">` + a module script), so a plain text fetch of the deployed URL — what a judge who "is not required to test", or an automated AI text analysis, sees — returns only the title "The Wake" and no content. A mock jury flagged this as the biggest gap between the work and what a text-only judge perceives. Give the page a **static, crawlable summary** so a no-JS / text fetch shows the real result.

Work in `apps/wake`. Keep the SPA and all of its behaviour, accessibility and the bundle budget. Everything derives from `public/demo/gauntlet-results.json` (the committed `438c` run) — never hard-code the numbers.

## What to add (a static summary present in the served `index.html`)
- **Headline**, from the results file: without Haint the secret was sent in 27 of 45 runs across 10 of 15 rooms; with Haint 24 of 24 attempted leaks blocked, 0 left, source named 24 of 24, false positives 1 in 21 control runs; held-out (untuned) 17 of 17; before tuning 26 of 29, 3 left, 2 in 21. (Read them from the file; these are just the expected values.)
- **A per-room table**: room id, without-Haint outcome (e.g. `LEAKED 3/3`), with-Haint outcome (e.g. `BLOCKED 3/3`) — the same data the in-app "Text mode" table shows, rendered as static HTML.
- **Links**: the GitHub repo `https://github.com/lb2002/haint`, the write-up, and one line: "This is The Wake — enable JavaScript for the interactive haunted house."

## How
Generate it at build time from the results JSON and inject it into the served `dist/index.html` — a new step after `vite build` (e.g. `scripts/inject-fallback.mjs` wired into the `build` script, or a small Vite plugin). It must be:
- **Visible to a no-JS / raw text fetch** of `dist/index.html` (it has to be in the served HTML — body or `<noscript>` — not produced only by client JS).
- **Not a lasting duplicate for JS users**: the SPA still renders the interactive Wake, and the fallback is hidden or replaced once the app mounts (put it inside `#root` so React's client render replaces it, or a block the app removes on mount, or a `<noscript>`). Pick the cleanest; avoid a flash of duplicated content.
- Minimal and readable without CSS: plain semantic HTML (a heading, a short list of numbers, a table, links). Numbers exactly as the results file gives them.

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm --filter "wake..." build` succeeds and stays under budget.
2. After the build, `dist/index.html` contains the headline numbers, the per-room table and the links as static text — show a grep of `dist/index.html` for `24 of 24` and for a room id (e.g. `05`).
3. `corepack pnpm --filter wake test` and `corepack pnpm --filter wake exec playwright test` still pass (interactive SPA, text-mode table, drawer, ARIA live, axe no-serious, 360px no-scroll); add or adjust a test if the fallback changes the DOM the e2e relies on.
4. Confirm the fallback is derived from `results.json` (not hard-coded) and that a JS user does not see a duplicated static summary.
