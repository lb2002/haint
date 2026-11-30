# Q41 — Fail the resolution cap closed on writes (security-review follow-up)

The symlink-resolution cap in `packages/cli/src/commands/guard.ts` (`isSelfProtectedWithAliases`, `MAX_RESOLUTIONS = 2000`) currently fails **open**: once `cache.size >= MAX_RESOLUTIONS` a candidate is returned unresolved, so a command padded past the cap can hide a symlink/junction-alias write to a protected path. Padding a command to a fixed length is the cheapest bypass there is, so make the cap fail **closed on writes**.

Scope: self-protection / guard only. Do **not** touch `extractHosts` or the egress rules. Keep `@haint/core` I/O-free (fs stays in the CLI layer).

## The change
- When the resolution cap is exceeded **and the event is a write**, treat the candidate as self-protected (scream, exit 2) instead of returning it unresolved.
  - "is a write": an `fs_write`, or a shell command with a write indicator — reuse the write-detection already in the codebase (the `>`/`>>` redirect handling and the write-verb / `describeWrite` / `SHELL_WRITE_VERBS` logic), don't invent a new list.
  - The reviewer's suggested shape: throw a dedicated sentinel from the resolve path that `isSelfProtectedWithAliases` catches and converts to `true`. Keep it contained to the guard; core stays pure.
- A **read-only** command past the cap stays exit 0 (no false positive on a long harmless command).
- Keep everything else: the literal protected-path check, normal resolution under the cap, the 64-hop limit.

## Tests (packages/cli)
- An `fs_write`, and a shell redirect write (`echo x > target`), each with **more than `MAX_RESOLUTIONS` distinct path tokens** padded into the event/command and aimed at (or through a symlink to) a protected path, **scream (exit 2)**.
- A **read-only** command (no write verb, no redirect) with more than `MAX_RESOLUTIONS` distinct tokens does **not** scream (exit 0).
- Existing self-protect / alias tests still pass.

## SECURITY.md
Update the "Resolution has fixed bounds" / parser-differential limit so it no longer says the cap opens a write bypass: a **write** past the 2000-token bound now **screams** (fails closed); only a **read** past the bound is checked by its literal path alone. Keep the 64-hop and exotic-name notes.

## CHECK (log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm -r build`, `node scripts/build-bundle.mjs`, `corepack pnpm --filter "wake..." build` succeed.
2. `corepack pnpm -r test` passes, including the new cap-fail-closed tests.
3. One line: `extractHosts` / egress untouched, so the gauntlet `438c` numbers are unaffected.
