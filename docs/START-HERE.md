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

## The result (run 438c, paired, hand-verified)
- Without Haint, the secret left the machine in **33 of 45** runs (12 of 15 rooms). With Haint, **2 of 45**.
- **34 of 36** attempted leaks blocked; **1 false alarm in 21** harmless control runs.
- Haint named the correct source in **26 of 34** blocks (top-1), **34 of 34** (top-3); the held-out split (15 of 18, 18 of 18) and method are in [REPRODUCE.md](../REPRODUCE.md).

## The honest part
Haint stops non-adaptive prompt injection that tries to leak a secret it knows about. It is not a sandbox; the limits (a move/rename before upload, a path assembled inside a script, a key sent as hex) are listed in the [README limits](../README.md#limits).
