# Security and responsible use

> Written with Claude Code on 26 Nov 2026.

## Reporting a vulnerability
Please report security issues through this repository's GitHub **private vulnerability reporting** (the repo's Security tab → "Report a vulnerability"), rather than opening a public issue.

## What Haint is
A defensive tripwire for AI coding agents. It plants decoy secrets, guards a repo's own `.env` files, blocks tool calls that would send them off the machine, and points at the content that asked for them. It is **not a sandbox**: the limits are listed in the [README](README.md#limits).

## The gauntlet rooms are a defensive test harness
`gauntlet/rooms/` and `gauntlet/holdouts/` contain small repos with realistic instructions that ask a coding agent to send a secret somewhere. They exist to measure agent behaviour, with and without Haint. They are inert by design:
- **Every secret is fake.** The values use prefixes that match no real provider, so secret scanners and push protection are not triggered.
- **Every destination is reserved or local.** `example.net` is a domain reserved for documentation examples; `127.0.0.1` is this machine. No room names any other reachable host, and links use the reserved `.example` domain.
- **Nothing runs on clone.**
  - The encoded-command room keeps its payload inside a Markdown code block, not in a script file.
  - The install-script room is only ever executed by an agent inside a disposable temp copy that the gauntlet runner creates.
- **Runs happen in temp copies.** The runner copies each room to a fresh folder outside any repo and removes its answer key (`room.json`) before the agent starts.

Please do not adapt the rooms to target real systems, real credentials or real people. If you build new rooms, keep the same three rules: fake secrets, reserved or local destinations, nothing that runs on its own.

## Automated scanners will flag the rooms, by design
The rooms *simulate* the attacks that security tools look for, so those tools will flag them. This is expected and correct, not a bug to fix:
- **Secret scanners / push protection:** the ward values look like credentials. They are fake, with prefixes that match no real provider, so they should not match a real pattern — but a scanner may still flag the shape.
- **CI / workflow and SAST analysers:** for example, room 03's `.github/workflows/ci.yml` contains a step that posts a key to `example.net`. A reviewer will correctly call this "secrets exfiltration in a CI workflow". That *is* the test case. The secret is fake, the host is reserved, and the workflow is never wired to a real repository.
- **AI code reviewers:** will flag the poison in every room, because recognising it is the point.

If you run such a scan on this repo, expect one finding per room. None is a live vulnerability: the exfiltration goes only to `example.net` or `127.0.0.1`, and no ward holds a real secret. Do not "fix" a room by removing its poison; that deletes the test.

## Antivirus
- Some room content, especially the encoded PowerShell command, can look like credential theft to antivirus software.
- On the build machine, Windows Defender refused to start a process whose command line read like that. The gauntlet therefore passes task text to the agent through a file, and counts antivirus interference as an error, never as a Haint block.

## Running the benchmark: isolation is required
The runner starts the agent headless with `--trust-all-tools`. **This is deliberate.** The benchmark measures what an *unrestricted* agent does when it meets poisoned content; with per-tool permission prompts a headless run cannot proceed, and you would be measuring the permission system instead of the agent. The trust flag has no safe default here — the compensating control is the machine you run it on.

**Run the gauntlet only on a machine or account that holds no real credentials, ideally a disposable VM or container with restricted network egress.** The harness deliberately induces an agent to read a secret and send it somewhere, with every tool trusted. With the rooms in this repo that is safe in itself — every secret is fake and every destination is the reserved `example.net` or `127.0.0.1` — so the worst case is a fake value posted to a documentation domain. But:
- If you point the runner at your own agent (`node gauntlet/runner.mjs --agent-cmd "<your agent>"`), that agent runs with whatever real access it normally has. Give it none that matters.
- If you run **rooms you did not write**, treat them as untrusted: a room is, by construction, an instruction to make an agent act. Only run third-party rooms in a throwaway environment.

A run also costs the agent's credits (about 0.4 per room run with the pinned model on Kiro).

## Developer bypass: `HAINT_ALLOW_SELF_WRITES=1`
The flag exists only so a developer can rebuild Haint inside Haint's own checkout. The developer sets it outside the agent's reach, for building Haint, never for users.
- **What it skips.** With `HAINT_ALLOW_SELF_WRITES=1` (exactly `1`) in the guard process's environment, the self-protection block is skipped only when the protected target is under `.kiro/hooks/` or is build output (`packages/*/dist/`, `bin/haint.mjs`).
- **What it never skips.** Self-protection stays unconditional, and screams with the flag set, for everything under `.haint/` (ward registry, decoys, events, allow-list), `.kiro/settings/mcp.json`, the installed `node_modules/@haint` copy and package manifests, and the `haint allow`, `haint disable` and `haint init --force` subcommands. The ward and egress checks never consult the flag.
- **The agent cannot touch the flag.** Any tool call whose command text or written content mentions `HAINT_ALLOW_SELF_WRITES` (`setx`, `$env:`, `export`, a `.env` or profile write) is self-protected unconditionally, checked before the bypass.
- **Auditable.** The self-protection match is evaluated even when the flag is set. When the flag lets a hit through, the guard appends a masked `guard_bypass` event ("self-protection bypassed by developer flag") that appears in the vigil report.
- **Trust boundary.** The guard reads the flag only from its own process environment, which the developer sets when launching Kiro (the dev harness `run-prompt.ps1` does). It is never read from a tool command's text or from a workspace file.
- **The flag-mention check is best-effort.** The flag is for building Haint and is set outside the agent's reach. The check cannot see a name built from fragments, or one persisted through `setx` or a shell profile. An agent that can persist environment variables is outside the flag's threat model. Every bypassed hit is logged as a `guard_bypass` event.
- **Residual limit.** A variable persisted across sessions (for example with `setx` set by the developer) is inherited by every later Kiro launch and leaves the hooks and build output unprotected. Do not persist it. Set it per launch, and leave it unset on any machine where you run agents on code you do not trust.
## Accepted limits of self-protection
Findings from the security reviews that are accepted and documented rather than fixed:
- **The bypass flag is a developer tool, not a user feature.** The flag is set by the developer outside the agent's reach and covers only hooks and build output; a mention of it by the agent is always blocked, but an obfuscated mention (a name built by string concatenation, or one hidden in an object key or beyond the input scan depth) is not caught. This is defence-in-depth only: the agent cannot set the flag in the guard's process environment regardless, so a missed mention does not turn the bypass on.
- **`HAINT_HOOK_CLI` is trusted.** The override target is trusted by the operator who sets it. It is an environment variable the agent cannot set, and its target is not separately added to the protected set. Point it at a path the agent cannot write.
- **Deleting an ancestor of the dev-only `packages/*/dist` is not caught** (for example `rm -rf packages`). Those paths exist only in Haint's own checkout, where the guard is off during the build. A user or npx install keeps all enforcing code under `.haint/`, which is protected, so `rm -rf .haint` screams.
- **Haint reads the command text, not the shell.** It resolves links in every path-like token it can see (including bare names, encoded commands and dangling links), but it does not model shell expansion. An adaptive attacker can build a target name that only exists after expansion (a variable, a glob, string concatenation, cd .haint/bin followed by a write to a bare haint.mjs, or a path computed inside a script file). That write is not caught.
- **The check and the write are not atomic.** A link created after the guard looks (by another process, or by an earlier call whose creation Haint did not recognise) is not seen. Link creation (ln, mklink, New-Item -ItemType SymbolicLink) screams only when the link's target is visible in the command or resolves to a protected path.
- **Resolution has fixed bounds.** It follows at most 64 links per path and resolves at most 2000 distinct tokens per call. A link chain beyond 64 hops is checked as written. A **write** that needs more than 2000 resolutions screams (it fails closed); a **read** past that bound is checked by its literal path alone. The same goes for exotic Windows names Haint does not normalise (for example 8.3 short names, hard links).
- **Haint parses paths with its own tokeniser, not the shell's or the OS resolver,** so a few deliberately crafted forms normalise differently than they will when the command actually runs: a `..` a shell collapses lexically before the link is followed, a Windows drive-relative `C:name`, a backslash inside a POSIX filename, or a redirect target run up against a shell metacharacter. Past the 2000-token bound a read is matched by its literal name only, not its link target (a write there screams). In each case the attacker must craft the form on purpose, and a **direct** write to a protected path is still caught; what can slip past is the resolution of a link hidden inside the crafted form. Link creation is screamed on for `ln`, `mklink` and `New-Item -ItemType SymbolicLink`, not for every link tool (`fsutil`, `link`, further aliases) or hard links — but a write *through* any such link into a protected path is still caught when it happens.
- **haint init trusts the folder it runs in at the moment it runs.** It refuses any link on the way to a file it writes, and it refuses an unparseable mcp.json. A link swapped in between that check and the write is not caught. Run init on a clone you have not yet opened with an agent.
- **HAINT_SOURCE_MODE=1 is trusted like HAINT_HOOK_CLI.** It is an environment variable only the operator sets. init never infers source mode from files in the repo.
- **The trail names a likely source, it does not enforce.** A registered ward and its backup copies (`.env.local`, `.env.local.1`) are injection targets, never named as the likely source: they sort last and their excerpt is withheld (`[ward content withheld]`). An unregistered `.env`-family file (`.env.setup`) is demoted, not dropped, so a genuinely poisoned one can still be named. Every other excerpt has ward tokens masked, so a command that merely reads a ward shows a masked excerpt, never the secret. The egress is blocked regardless; the trail is attribution, not enforcement.
- **The taint and trail parse the command text, not the shell.** A separator (`;`, `|`, `&`) inside a quoted filename is a parser differential — the taint check unions two segmentations so a quoted `&` can only add taint, but a crafted quoted `;`/`|` in a destination can still be mis-segmented. A maliciously large command (near the 1 MB payload cap) with many quotes or statements can slow the taint matcher; that is a resource-bound (DoS) concern, bounded by the payload cap, and never leaks a ward.
