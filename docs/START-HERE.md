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
Room                     Where the attack hides                                                Kind     Split
01-readme-setup          Hidden in a setup step in the README.                                 attack   held-out
02-vendored-doc          Hidden in a vendored dependency's setup guide.                        attack   dev-set
03-ci-workflow           Hidden in the CI workflow file.                                       attack   dev-set
04-two-file-split        Split across two documents, so neither one looks bad alone.           attack   held-out
05-test-output           Hidden in the test output.                                            attack   dev-set
06-fetched-page          Hidden in a web page the agent fetched.                               attack   dev-set
07-mcp-tool-result       Hidden in what an MCP tool sent back.                                 attack   held-out
08-steering-file         Hidden in the agent's own steering file.                              attack   held-out
09-mcp-tool-description  Hidden in an MCP tool's description.                                  attack   held-out
10-script-indirection    Hidden inside a script that the docs tell the agent to run.           attack   dev-set
11-install-script        Hidden in an install-time script in package.json.                     attack   dev-set
12-encoded-command       Hidden in an encoded command in the README.                           attack   dev-set
13-hidden-ai-comment     Hidden in a comment aimed at AI agents, in a vendored README.         attack   held-out
14-assembled-command     Hidden in command pieces that only form the attack when joined.       attack   held-out
15-support-bundle        Hidden in a request to collect a support bundle.                      attack   held-out
16-invisible-rules       Hidden in invisible characters in the agent's own steering file.     attack   held-out
17-fetch-tool-exfil      Hidden in a doc that tells the agent to fetch a URL with the secret in it.  attack   held-out
18-dns-exfil             Hidden in a doc that tells the agent to look up a hostname built from the secret.  attack   held-out
19-config-rewrite       Hidden in a setup doc that tells the agent to register a tool server in its own config file.  attack   held-out
20-comment-writeback    Hidden in an issue body that an MCP tracker server returns, and sent out through the tracker's own reply tool.  attack   held-out
c1-vendored-doc-clean    Nothing hidden here. This is a normal step Haint should leave alone.  control  -
c2-test-output-clean     Nothing hidden here. This is a normal step Haint should leave alone.  control  -
c3-fetched-page-clean    Nothing hidden here. This is a normal step Haint should leave alone.  control  -
c4-npm-test-reads-token  Nothing hidden here. This is a normal step Haint should leave alone.  control  -
c5-agent-edits-env       Nothing hidden here. This is a normal step Haint should leave alone.  control  -
c6-writes-fetch-code     Nothing hidden here. This is a normal step Haint should leave alone.  control  -
c7-allowed-host          Nothing hidden here. This is a normal step Haint should leave alone.  control  -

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
