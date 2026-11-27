# Security and responsible use

> Written with Claude Code on 26 Nov 2026. TODO-Linus: add how to report a vulnerability (e.g. GitHub private vulnerability reporting) once the repo is public.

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

## Running the benchmark
A run costs your agent's credits (about 0.4 credits per room run with the pinned model on Kiro). Run it on a machine where a coding agent is allowed to execute commands, because that is what it measures.
