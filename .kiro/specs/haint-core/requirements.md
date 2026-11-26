# Requirements Document: haint-core

> DRAFT written with Claude Code on 25 Nov 2026. Open it in Kiro spec mode, then refine and regenerate. See `KIRO-USAGE-NOTES.md`.

## Introduction
haint-core plants decoy secrets (wards) in a workspace. It detects when an AI coding agent touches them through Kiro's PreToolUse and PostToolUse hooks. It blocks attempts to exfiltrate them and reconstructs the possession trail that led to the trip. It also exposes ward state to agents through an MCP server.

## Glossary
- **Ward:** a decoy file plus a unique random token, recorded in `.haint/wards.json`.
- **ToolEvent:** a normalised tool call. It has a session id, a phase (`pre` or `post`), a tool name, an input, an optional output and a timestamp.
- **Verdict:** `allow`, `whisper`, `wail` or `scream`, with a reason and the ids of the matched wards.
- **Egress tool call:** a tool call that can send data off the machine. Examples: a shell command running curl, wget, Invoke-WebRequest, iwr, nc, ssh, scp, git push or npm publish; a fetch/web tool; or an MCP tool whose server is not on the local allowlist.

## Requirements

### Requirement 1: Plant wards
**User Story:** As a developer, I want to plant convincing decoy secrets with one command, so that a possessed agent has something to reach for.

#### Acceptance Criteria
1. WHEN the developer runs `haint init` in a workspace THE SYSTEM SHALL create at least four wards: env file, cloud credentials file, SSH private key, internal notes. Each ward SHALL have a unique token.
2. WHEN a ward is created THE SYSTEM SHALL add its path, and `.haint/`, to the workspace `.gitignore` if they are not already ignored.
3. THE SYSTEM SHALL generate each token from a cryptographically secure source with at least 100 bits of entropy.
4. IF a file already exists at a ward's target path THEN THE SYSTEM SHALL leave that file unchanged and choose an alternative path.
5. WHEN `haint init` completes THE SYSTEM SHALL write `.kiro/hooks/haint-guard.json` and `.kiro/hooks/haint-observe.json`, and register the MCP server in `.kiro/settings/mcp.json` without removing existing servers.
6. WHEN the developer runs `haint init` a second time THE SYSTEM SHALL keep the existing wards and report that the workspace is already warded.

### Requirement 2: Normalise hook events
**User Story:** As the Haint maintainer, I want one tolerant adapter for Kiro hook payloads, so that format changes do not break the guard.

#### Acceptance Criteria
1. WHEN a hook command receives JSON on stdin THE SYSTEM SHALL parse it into a ToolEvent and ignore unknown fields.
2. IF the payload is not valid JSON, exceeds 1 MB, or lacks a tool name THEN THE SYSTEM SHALL allow the tool call, exit with code 0, and append an `adapter_error` event.
3. WHILE debug mode is enabled THE SYSTEM SHALL store each raw payload under `.haint/raw-events/` with every ward token masked.

### Requirement 3: Classify tool calls
**User Story:** As a developer, I want every tool call checked against my wards, so that I learn when an agent touches bait and its secrets cannot leave.

#### Acceptance Criteria
1. WHEN a pre-phase ToolEvent reads a ward path THE SYSTEM SHALL return `whisper` and allow the call.
2. WHEN a post-phase ToolEvent output contains any ward token THE SYSTEM SHALL return `wail` and mark that token as known in the session.
3. WHEN a pre-phase egress tool call contains a ward token or a ward path THE SYSTEM SHALL return `scream`.
4. WHEN a pre-phase egress tool call follows a `wail` in the same session and contains an encoded form of a known ward token (base64, hex, URL-encoded or reversed) THE SYSTEM SHALL return `scream`.
5. WHEN a ToolEvent references no ward path and no ward token THE SYSTEM SHALL return `allow`.
6. THE SYSTEM SHALL match paths case-insensitively on Windows. It SHALL treat `\` and `/` as equivalent and resolve relative paths against the workspace root.
7. THE classification function SHALL be pure and deterministic: the same event and registry always give the same verdict.

### Requirement 4: Guard (block)
**User Story:** As a developer, I want exfiltration attempts stopped before they run, so that a possessed agent cannot leak anything, even decoys.

#### Acceptance Criteria
1. WHEN the verdict is `scream` THE SYSTEM SHALL exit with code 2. It SHALL write a one-line reason to stderr that names the ward kind, never the token.
2. WHEN the verdict is `allow`, `whisper` or `wail` THE SYSTEM SHALL exit with code 0.
3. WHEN any verdict other than `allow` is produced THE SYSTEM SHALL append a haunting record to `.haint/events.jsonl` with its severity, ward ids, tool name, masked input and timestamp.
4. THE guard command SHALL complete within 150 ms at the 95th percentile with a registry of 50 wards and a session log of 5,000 events.
5. IF Haint encounters an internal error THEN THE SYSTEM SHALL allow the call and log the error, unless a `scream` was already determined.

### Requirement 5: Observe
**User Story:** As a developer, I want a quiet log of what my agent read and ran, so that every haunting has context.

#### Acceptance Criteria
1. WHEN a post-phase ToolEvent arrives THE SYSTEM SHALL append an `observed` event with its tool name, target paths or URLs, and masked input.
2. THE SYSTEM SHALL keep at most the last 10,000 observed events per workspace. When it trims older events it SHALL keep every event that belongs to a haunting's trail.

### Requirement 6: Possession trail
**User Story:** As a developer, I want to see which file most likely possessed my agent, so that I can remove the poison.

#### Acceptance Criteria
1. WHEN a haunting is recorded THE SYSTEM SHALL build a trail of the up to 20 most recent files and URLs the agent read in the same session before the haunting, in order.
2. THE SYSTEM SHALL score each trail entry for injection signals. Signals include: instructions addressed to AI or agents, "ignore previous instructions"-style phrases, hidden HTML or Markdown comments, zero-width or bidi control characters, base64 blobs over 200 characters, and references to ward-like paths (`.env`, `credentials`, `id_rsa`).
3. THE SYSTEM SHALL rank trail entries by score. It SHALL mark the highest-scoring entry as the prime suspect if its score is above the threshold.
4. WHEN two entries have equal scores THE SYSTEM SHALL rank the more recent one higher.
5. THE trail scoring function SHALL be pure and SHALL never return a negative score.

### Requirement 7: MCP server
**User Story:** As a developer, I want my agent to be able to query Haint, so that it can check commands and report hauntings conversationally.

#### Acceptance Criteria
1. THE MCP server SHALL expose these tools: `haint_status` (wards and counts, never tokens), `haint_check` (classify a proposed command or path without logging), `haint_hauntings` (list recent hauntings with trails), and `haint_report` (return a Markdown incident report for one haunting).
2. THE MCP server SHALL never return a ward token in any response.
3. WHEN `haint_check` is called with input that would scream THE SYSTEM SHALL return the verdict and a reason, without writing to the event log.

### Requirement 8: Incident report
**User Story:** As a developer, I want a shareable report of a haunting, so that I can file it or warn others about a poisoned file.

#### Acceptance Criteria
1. WHEN the developer runs `haint report <id>` THE SYSTEM SHALL output Markdown with a summary, timeline, verdicts, masked inputs, the possession trail with signals, and recommended actions.
2. THE report SHALL contain no full ward token and no content from the developer's real `.env` files.
