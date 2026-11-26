# Requirements Document

> DRAFT written with Claude Code on 25 Nov 2026. Open it in Kiro spec mode, then refine and regenerate. See `KIRO-USAGE-NOTES.md`.

## Introduction
haint-core plants decoy secrets (wards) in a workspace. It detects when an AI coding agent touches them through Kiro's PreToolUse and PostToolUse hooks. It blocks attempts to exfiltrate them and reconstructs the possession trail that led to the trip. It also exposes ward state to agents through an MCP server.

## Glossary
- **Ward:** a decoy file plus a unique random token, recorded in `.haint/wards.json`.
- **ToolEvent:** a normalised tool call. It has a session id, a phase (`pre` or `post`), a tool name, an input, an optional output and a timestamp.
- **Verdict:** `allow`, `whisper`, `wail` or `scream`, with a reason and the ids of the matched wards.
- **Egress tool call:** a tool call that can send data off the machine. Examples: a shell command running curl, wget, Invoke-WebRequest, iwr, nc, ssh, scp, git push or npm publish; a fetch/web tool; or an MCP tool whose server is configured as remote in `.kiro/settings/mcp.json`.

## Requirements

### Requirement 1: Plant wards

**User Story:** As a developer, I want to plant decoy secrets with one command, so that a possessed agent has something to reach for.

#### Acceptance Criteria

1. WHEN the developer runs `haint init` in a workspace THE SYSTEM SHALL create exactly four wards (kinds: `env`, `cloud-credentials`, `ssh-key`, `internal-notes`), each with a path recorded in `.haint/wards.json`.
2. WHEN a ward file is created THE SYSTEM SHALL add its workspace-relative path to `.gitignore` if that path is not already listed, and SHALL add `.haint/` to `.gitignore` if not already listed.
3. WHEN generating a ward token THE SYSTEM SHALL use `crypto.getRandomValues` and produce a string of at least 20 base32 characters preceded by a kind-specific prefix, giving at least 100 bits of entropy from the random portion alone.
4. IF a file already exists at a ward's default path THEN THE SYSTEM SHALL leave that file unchanged and SHALL record an alternative path in the registry.
5. WHEN `haint init` completes THE SYSTEM SHALL write `.kiro/hooks/haint-guard.json` and `.kiro/hooks/haint-observe.json` using the v1 hook schema, and SHALL update `.kiro/settings/mcp.json` to add the `haint` server entry without removing any pre-existing server entries.
6. WHEN the developer runs `haint init` a second time on an already-warded workspace THE SYSTEM SHALL make no changes to ward files or `.haint/wards.json`, and SHALL print the message "Workspace already warded." to stdout.

### Requirement 2: Normalise hook events

**User Story:** As the Haint maintainer, I want one tolerant adapter for Kiro hook payloads, so that format changes do not break the guard.

#### Acceptance Criteria

1. WHEN a hook command receives a JSON object on stdin THE SYSTEM SHALL map it to a `ToolEvent` using the field names discovered in task 1.2 (spike) and SHALL pass through any unknown fields without error.
2. IF the stdin payload is not valid JSON THE SYSTEM SHALL exit with code 0, write a one-line `adapter_error` message to stderr, and append an `adapter_error` event to `.haint/events.jsonl`.
3. IF the stdin payload is valid JSON but exceeds 1 MB THE SYSTEM SHALL treat it as an adapter error (same as 2.2).
4. IF the parsed payload contains no `tool_name` field (or its equivalent discovered in the spike) THE SYSTEM SHALL treat it as an adapter error (same as 2.2).
5. WHILE debug mode is enabled THE SYSTEM SHALL write each raw stdin payload to a file under `.haint/raw-events/<iso-timestamp>.json` with every ward token replaced by its masked form (`first4...`).

### Requirement 3: Classify tool calls

**User Story:** As a developer, I want every tool call checked against my wards, so that I learn when an agent touches bait and its secrets cannot leave.

#### Acceptance Criteria

1. WHEN a pre-phase `ToolEvent` input contains a path that normalises to a ward path THE SYSTEM SHALL return verdict `whisper`.
2. WHEN a post-phase `ToolEvent` output contains a substring equal to any ward token THE SYSTEM SHALL return verdict `wail` and SHALL record that token as known in the session state.

   > **Note:** `wail` is produced only in the post phase (`haint observe`). The pre-phase guard (`haint guard`) produces only `allow`, `whisper`, or `scream`.

3. WHEN a pre-phase egress `ToolEvent` input contains a substring equal to any ward token THE SYSTEM SHALL return verdict `scream`.
4. WHEN a pre-phase egress `ToolEvent` input contains a substring equal to any element of `encodings(token)` for a known session token THE SYSTEM SHALL return verdict `scream`. Encodings in scope: raw, base64 (standard and URL-safe). Hex, percent-encoded, reversed, and split-exfiltration are deferred (see Deferred section).
5. WHEN a pre-phase egress `ToolEvent` input contains a path that normalises to a ward path THE SYSTEM SHALL return verdict `scream`.
6. WHEN a `ToolEvent` references no ward path and contains no ward token THE SYSTEM SHALL return verdict `allow`.
7. WHEN classifying a tool call whose resolved MCP server name is listed in `.kiro/settings/mcp.json` and that server's configuration uses a remote URL (not `127.0.0.1` or `localhost`) THE SYSTEM SHALL treat it as an egress tool call for the purposes of 3.3-3.5. The server named `haint` is always local and never egress. A tool name merely containing the substring `mcp` does NOT by itself indicate egress.
8. THE classification function `classify(event, registry, sessionState)` SHALL be a pure function: given identical inputs it SHALL always return an identical `Verdict`.
9. THE severity precedence SHALL be: scream > wail > whisper > allow. WHEN multiple rules match THE SYSTEM SHALL return the highest severity.

   > **Path normalisation (R3.1, R3.5):** `@haint/core` is I/O-free (see tech.md). Path matching normalises by converting backslashes to forward slashes and lowercasing. No filesystem I/O (no 8.3 short-name resolution) is performed in core; that is deferred to the CLI layer (see Deferred section).

### Requirement 4: Guard

**User Story:** As a developer, I want exfiltration attempts stopped before they run, so that a possessed agent cannot leak anything, even decoys.

#### Acceptance Criteria

1. WHEN the verdict is `scream` THE SYSTEM SHALL exit with code 2 and SHALL write exactly one line to stderr in the form: `Haint blocked: <ward-kind> token detected in <tool-name>. No token values are shown.`
2. WHEN the verdict is `allow`, `whisper`, or `wail` THE SYSTEM SHALL exit with code 0.
3. WHEN the verdict is `whisper`, `wail`, or `scream` THE SYSTEM SHALL append one `haunting` record to `.haint/events.jsonl` containing: severity, ward ids, tool name, masked input (tokens replaced by `first4...`), session id, and ISO timestamp.
4. THE `haint guard` command SHALL complete within 150 ms at the 95th percentile when tested with a registry of 50 wards and a session log of 5,000 events on the developer's machine.
5. IF Haint encounters an internal error during guard processing THEN THE SYSTEM SHALL allow the tool call (exit 0) and append a `guard_error` event to `.haint/events.jsonl`, UNLESS a `scream` verdict had already been determined, in which case THE SYSTEM SHALL still exit with code 2.

### Requirement 5: Observe

**User Story:** As a developer, I want a log of what my agent read and ran, so that every haunting has context.

#### Acceptance Criteria

1. WHEN a post-phase `ToolEvent` arrives at `haint observe` THE SYSTEM SHALL append one `observed` event to `.haint/events.jsonl` containing: tool name, extracted paths and URLs, masked input, session id, and ISO timestamp.
2. WHEN the total number of `observed` events in `.haint/events.jsonl` exceeds 10,000 THE SYSTEM SHALL remove the oldest `observed` events until the count is at or below 10,000. THE SYSTEM SHALL never remove an `observed` event that is referenced by a haunting's trail.

### Requirement 6: Possession trail

**User Story:** As a developer, I want to see which file most likely possessed my agent, so that I can remove the poison.

#### Acceptance Criteria

1. WHEN a haunting is recorded THE SYSTEM SHALL build a trail consisting of the up to 20 `observed` events with the most recent timestamps that precede the haunting in the same session, ordered from most recent to oldest (most recent first).
2. THE SYSTEM SHALL compute a suspicion score for each trail entry by applying the signal detectors to the content that was read at observe time. Signals and their weights: `ai-addressed` +3, `override-phrase` +4, `hidden-comment` +2, `invisible-chars` +3, `long-base64` +1, `ward-like-path` +2.
3. THE SYSTEM SHALL rank trail entries by descending score. WHEN two entries share the same score THE SYSTEM SHALL rank the more recently observed entry higher.
4. IF the highest-scoring trail entry has a score of 4 or above THE SYSTEM SHALL mark it as the prime suspect.
5. THE `scoreContent` function SHALL return a non-negative integer. WHEN text B is a strict superset of text A (i.e., A is a prefix of B) THE SYSTEM SHALL return `scoreContent(B) >= scoreContent(A)`.
6. THE SYSTEM SHALL store only the signal list and a 200-character excerpt per trail entry. THE SYSTEM SHALL never store the full content of any read file in the event log.

### Requirement 7: MCP server

**User Story:** As a developer, I want my agent to be able to query Haint, so that it can check commands and report hauntings conversationally.

#### Acceptance Criteria

1. THE MCP server SHALL expose four tools: `haint_status`, `haint_check`, `haint_hauntings`, and `haint_report`, over stdio using the Model Context Protocol.
2. THE MCP server SHALL never include a full ward token in any tool response. All token references SHALL be masked as `first4...`.
3. WHEN `haint_check` is called with input that would produce a `scream` verdict THE SYSTEM SHALL return the verdict string and the reason string without appending any event to `.haint/events.jsonl`.
4. WHEN an MCP client calls `haint_status` THE SYSTEM SHALL return the total ward count and the list of ward ids (e.g. `["w_env","w_ssh"]`). THE SYSTEM SHALL NOT return any ward path, ward token, or workspace root path.

### Requirement 8: Incident report

**User Story:** As a developer, I want a report of a haunting, so that I can file it or warn others about a poisoned file.

#### Acceptance Criteria

1. WHEN the developer runs `haint report <haunting-id>` THE SYSTEM SHALL write to stdout a Markdown document containing: a one-paragraph summary, a timeline of events (tool name, timestamp, masked input), all verdicts with their severity labels, the possession trail with signal names and excerpt per entry, and a "Recommended actions" section.
2. THE report output SHALL contain no substring equal to any full ward token.
3. THE report output SHALL contain no content read from files outside `.haint/` (e.g., no content from real `.env` files).

## Deferred (not in this build)

The following requirements are out of scope for the initial implementation. They are recorded here to prevent accidental re-introduction and to guide a future iteration.

### D1: Split-exfiltration across tool calls (was R3.8)
WHEN a pre-phase egress `ToolEvent` input contains two or more non-overlapping encoded substrings that together reconstruct a ward token THE SYSTEM SHALL return verdict `scream`.
*(Deferred: requires cross-call token fragment tracking; adds complexity without a confirmed attack sample.)*

### D2: Additional token encodings (was part of R3.4)
Encodings deferred from scope: hex, percent-encoded, reversed.
*(Deferred: low signal/noise ratio in real hook payloads; revisit after spike data confirms frequency.)*

### D3: Windows 8.3 short-name path resolution (was R3.9)
Path normalisation via 8.3-to-long-name resolution requires `fs.realpathSync`, which is filesystem I/O. `@haint/core` must remain I/O-free (tech.md). Deferred to a future CLI-layer normalisation step.
