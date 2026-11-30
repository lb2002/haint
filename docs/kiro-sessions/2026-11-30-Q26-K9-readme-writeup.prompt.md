Fill every TODO-after-run placeholder in README.md and docs/KIRO-WRITEUP.md from these sources, nothing else:
- the newest gauntlet results.json (headline strings verbatim)
- the transcripts in docs/kiro-sessions/ and gauntlet/results/
- git log
Every number must appear in results.json or a transcript; link the file. Do not add claims that have no source. Keep Linus's edits.
## Known facts provided (use these verbatim where a placeholder needs them; they are decided, not invented)
- **Newest results.json:** run `2026-11-28T19-09-47-098Z-438c` (the definitive after-tuning run). Its `headline.bare`, `headline.haint`, `headline.beforeTuning` and `heldOut.haint` are the verbatim strings to quote.
- **Install command:** `npx github:lb2002/haint` (then `haint init`). Repo: `https://github.com/lb2002/haint`. If a placeholder expects a concrete install line, use this. (A note that the published bin/bundle is finalised at publish is fine; do not claim it's on npm.)
- **Author / first name:** Linus's first name stays in the repo — keep existing "Linus" references; do not scrub them.
- **Features that now exist (committed), so their placeholders are real, not TODO:** the MCP server (`haint_check`, `haint_hauntings`, `haint_status`, `haint_report`; a haint-server call is not counted as egress; redaction fails closed); the warden agent (`.kiro/agents/warden.json`, read-only, `kiro-cli agent validate` passes); the Power (`power/` — plugin.json, mcp.json, haint-responder skill); the Wake (built, screenshots in `../docs/screenshots/`, Playwright+axe green); PBT (fast-check; caught a real `.env.local` host-parse false-positive bug, fixed).
- **Hosting:** Cloudflare Pages (`apps/wake/wrangler.toml`); the deployed URL is pending Linus's deploy — leave it as a clearly-marked pending link, do not invent a URL.
- Still genuinely pending (leave a short pending marker, do not invent): the live demo URL and the video link.

CHECK: Select-String -Path README.md,docs\KIRO-WRITEUP.md -Pattern 'TODO-after-run' returns nothing (a clearly-marked "pending Linus" link for the demo URL and video is acceptable and is not a TODO-after-run). Every number in the headline matches results.json exactly.
