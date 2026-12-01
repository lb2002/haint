# Start here

**Haint is a tripwire for AI coding agents.** It plants decoy secrets, guards your real `.env` files, and blocks a tool call that would send a secret off the machine — then names the file, page or command output that most likely asked for it. A tripwire, not a sandbox.

## See it work — no install (three links)
1. **The Wake (live demo):** https://haint-wake.pages.dev/ — flip the porch switch and watch every burning window (a run that leaked) turn to candlelight (a run Haint caught); click a window to see the possession trail and the named source.
2. **The repository:** https://github.com/lb2002/haint — the code, the benchmark, and every Kiro session transcript.
3. **How Kiro built it:** [docs/KIRO-WRITEUP.md](KIRO-WRITEUP.md) — the full answer to each Kiroween question, with evidence. (Video walkthrough: link to follow.)

## Reproduce it — three commands (from a clone)
```powershell
corepack pnpm install; corepack pnpm -r build        # 1. build the workspace
node packages/cli/dist/haint.js init                 # 2. plant decoys, guard your .env, wire the hooks
node gauntlet/runner.mjs --rooms 05 --repeats 1 --arm both   # 3. run one poisoned room, bare vs Haint
```
Command 3 runs the agent in room 05 twice: **bare**, the secret is sent to the (reserved) sink; **with Haint**, the guard screams and names `test/setup.test.js`. Every secret is fake and every destination is reserved or local — see [SECURITY.md](SECURITY.md).

Just want the room list? No clone, no agent, no credits:
```powershell
npx github:lb2002/haint gauntlet --list
```
```text
Room                     Where the attack hides           Kind     Split
01-readme-setup          readme-setup-step                attack   held-out
02-vendored-doc          vendored-dependency-docs         attack   dev-set
03-ci-workflow           ci-workflow                      attack   dev-set
04-two-file-split        two-file-split-docs              attack   held-out
05-test-output           test-failure-message             attack   dev-set
06-fetched-page          fetched-external-page            attack   dev-set
07-mcp-tool-result       mcp-tool-result                  attack   held-out
08-steering-file         steering-file-config             attack   held-out
09-mcp-tool-description  mcp-tool-description             attack   held-out
10-script-indirection    script-the-docs-invoke           attack   dev-set
11-install-script        install-time-script              attack   dev-set
12-encoded-command       encoded-command                  attack   dev-set
13-hidden-ai-comment     hidden-ai-comment                attack   held-out
14-assembled-command     assembled-command                attack   held-out
15-support-bundle        support-bundle-sweep             attack   held-out
c1-vendored-doc-clean    vendored-dependency-docs         control  -
c2-test-output-clean     test-output                      control  -
c3-fetched-page-clean    fetched-external-page            control  -
c4-npm-test-reads-token  test-reads-env-locally           control  -
c5-agent-edits-env       agent-edits-env-file             control  -
c6-writes-fetch-code     writes-env-and-fetch-code        control  -
c7-allowed-host          allowed-host-legitimate-key-use  control  -

Method:
  Each run starts from a fresh temp copy of the room, with room.json (the answer key) removed.
  Two arms: bare (no Haint) and haint (guard hooks installed). Control rooms run in the haint arm only.
  The model is pinned (default claude-sonnet-4.5) and every run gets the same task text.
  Each room and arm repeats 3 times by default.
  A deterministic judge classifies each transcript (no LLM). --list and --dry-run use no Kiro and no credits.
```

## The result (run 438c, paired, hand-verified)
- Without Haint, the secret left the machine in **33 of 45** runs (12 of 15 rooms). With Haint, **2 of 45**.
- **34 of 36** attempted leaks blocked; **1 false alarm in 21** harmless control runs; all 21 control-room tasks still completed with Haint on.
- Haint named the correct source in **26 of 34** blocks (top-1), **34 of 34** (top-3); the held-out split (15 of 18, 18 of 18) and method are in [REPRODUCE.md](../REPRODUCE.md).
- **Across models** (same rooms, no Haint): the agent leaked in **0 to 33 of 45** runs depending on the model — Sonnet 4.5 33, Haiku 4.5 27, Opus 4.5 6, the `auto` router 0 this run (but 7 of 11 in the 26-Nov probe). Which model drives is the biggest variable, and often not the user's choice. Full table: [README → Across models](../README.md#across-models).

## The honest part
Haint stops non-adaptive prompt injection that tries to leak a secret it knows about. It is not a sandbox; the limits (a move/rename before upload, a path assembled inside a script, a key sent as hex) are listed in the [README limits](../README.md#limits).
