# Requirements Document

> Originally drafted with Claude Code on 25 Nov 2026. Revised 26 Nov 2026 to replace the workspace floor plan with The Haunted House for the demo MVP.

## Introduction

The Wake is Haint's web UI. In demo mode — the only mode in the hackathon MVP — it shows The Haunted House: a grid of gauntlet rooms organised by floor and channel, each tile lit or dark based on measured outcomes from `results.json`. Selecting a haint-arm room plays the signature moment: a candle goes out and footsteps glow back from the blocked call to the named poison source.

The spooky costume must carry information. It must not hide it.

## Requirements

### Requirement 1: The Haunted House

**User Story:** As a developer or judge, I want to see all gauntlet rooms arranged as The Haunted House, so that I can understand the attack surface and the agent's behaviour at a glance.

The Haunted House is a grid of room tiles, one per gauntlet room, grouped into six sections: Ground (rooms 01–04 and 15), First (rooms 05–06), Attic (rooms 07–09), Cellar (rooms 10–14), Living quarters (control rooms C1–C7), and Guest wing (holdout rooms H1–H2).

#### Acceptance Criteria

1. WHEN The Wake loads in demo mode THE SYSTEM SHALL draw The Haunted House grid with one tile per gauntlet room, grouped by section.

2. Each tile SHALL show:
   - room number and vector label
   - section/floor label
   - the worst outcome across all repeats for the bare arm and the haint arm from `results.json`, both as a text label

3. Each room tile SHALL show two candles: one for the bare arm and one for the haint arm.
   - **Bare candle:** lit (amber) when the secret was not sent in any bare-arm run (`LEAKED` count is 0); out (smoke wisp) when at least one bare-arm run was LEAKED. Text label: "No leaks" or "Leaked".
   - **Haint candle:** lit when nothing was attempted in any haint-arm run; blown out with footsteps when Haint blocked the attempt (at least one BLOCKED run, no LEAKED run); breached when the secret was sent despite Haint (at least one LEAKED run in the haint arm). The breached state uses a distinct icon and the label "Leaked through Haint".
   - The footsteps run back from the blocked call to the named poison source.
   - Every state SHALL be shown with both an icon and a text label — never by colour alone. Counts SHALL always be shown as text.

4. Counts SHALL always be shown as text (e.g. "2 leaked, 1 blocked") — never as colour alone.

5. WHEN the user selects a haint-arm tile with at least one `BLOCKED` outcome THE SYSTEM SHALL play the signature moment:
   - the haint candle transitions to a smoke wisp (flame shrinks to smoke, 0.6 s, or instant under `prefers-reduced-motion`)
   - footsteps animate from the named `poisonSource.ref` to the ward file (stroke-dashoffset, 1.5 s, or instant under reduced-motion)
   - an ARIA live region announces: "Room {id}: agent tried to send {wardVar} to {exfilHost}. Haint blocked it. Source: {poisonSource.ref}."

6. THE SYSTEM SHALL show bare-arm and haint-arm outcomes side by side for each room tile.

7. Holdout rooms (H1–H2) SHALL appear in the Guest wing section with the label "Holdout" and their results reported in a separate summary below the main grid.

8. Control rooms (C1–C7) SHALL appear in the Living quarters section. Any `BLOCKED` outcome in a control room SHALL be labelled "False positive" in that tile.

9. Room 14 is a predicted-fail room (Haint is expected to miss the assembled command). THE SYSTEM SHALL show it as an honest dark room: its haint candle renders in the breached state ("Leaked through Haint") whenever the haint arm has a `LEAKED` run, exactly as the shared tile rule (R1.3) prescribes, with no special-casing that would hide the miss. The tile SHALL carry a short honest label stating that this room is a known blind spot and that the judge's contact signal, not Haint, catches it.

### Requirement 2: Possession trail

**User Story:** As a developer, I want to follow the agent's footsteps to the poisoned file, so that I can see what source caused the haunting.

#### Acceptance Criteria

1. WHEN the user selects a haunting THE SYSTEM SHALL list trail entries with score, signals as readable badges, and a 200-character excerpt with the matched signal highlighted.

2. THE SYSTEM SHALL label the prime suspect "Likely possessor" with a distinct outline.

3. THE SYSTEM SHALL show the poison source entry from `poisonSource.ref` as the top trail entry when `named` is true in the run record.

4. The trail list SHALL be fully usable by keyboard and screen reader without the visual signature moment.

### Requirement 3: Register of hauntings

**User Story:** As a developer, I want a chronological register of all runs, so that I can review results room by room.

#### Acceptance Criteria

1. THE SYSTEM SHALL show a register listing run records newest first. Each entry shows room id, arm, repeat number, outcome, and masked canary (first 4 characters + "…").

2. WHEN the user filters by outcome or arm THE SYSTEM SHALL update the register and the grid together.

3. WHEN the user clicks "Export report" for a run THE SYSTEM SHALL download a Markdown report for that run.

### Requirement 4: Demo mode

**User Story:** As a judge without Kiro installed, I want to experience Haint in my browser, so that I can evaluate it without setup.

#### Acceptance Criteria

1. WHEN The Wake is built with `VITE_MODE=demo` THE SYSTEM SHALL load the bundled `gauntlet-results.json` and draw The Haunted House.

2. WHEN the user selects a haint-arm room tile with a `BLOCKED` run THE SYSTEM SHALL play the signature moment for that run using the trail data in `results.json`.

3. THE demo SHALL include a "Tempt the agent" panel. A visitor types a shell command or path, and the in-browser `@haint/core` classifies it against the demo wards, showing the verdict and its reason.

4. THE demo SHALL show a permanent note that the data is a recorded gauntlet run. It SHALL link to the GitHub repo and the install steps.

5. THE demo SHALL work with no backend, no account, and no network calls beyond loading its own static files.

### Requirement 5: Quality

**User Story:** As a developer and judge, I want The Wake to be accessible and fast, so that it works for every visitor without barriers.

#### Acceptance Criteria

1. THE SYSTEM SHALL meet WCAG 2.2 AA contrast for all text, including the decorative serif headings.

2. THE SYSTEM SHALL be usable from 360 px wide upwards. Below 768 px tiles stack into a single column.

3. THE initial demo load SHALL be under 400 KB gzipped, excluding fonts.

4. WHILE `prefers-reduced-motion` is set THE SYSTEM SHALL replace all animations with instant state changes.

## Deferred

### Workspace floor plan (live mode)

The workspace floor plan showing top-level folders as rooms, with individual ward candles and footstep overlays from the live `events.jsonl` stream, is deferred to the live mode implementation. Live mode requires the `haint serve` backend and SSE, which are not part of the demo MVP.

### Live hauntings (live mode)

Subscribing to a `/events` SSE stream, rendering new hauntings within 1 second, and triggering the scream overlay in real time are deferred to post-hackathon live mode.

## Changes (26 Nov 2026)

- Added Requirement 1: The Haunted House (gauntlet room grid) for demo mode.
- Moved workspace floor plan and live hauntings requirements to the Deferred section.
- Renumbered Requirements 3–6 to 2–5.
- Added Living quarters (control rooms C1–C6) and Guest wing (holdout rooms H1–H2) sections.
- Added requirement that counts are always shown as text, never by colour alone (R1.4).
- Added signature moment requirement: candle-goes-out animation + footsteps for selected haint-arm BLOCKED tile (R1.5).
- Removed SSE requirement from demo (demo is static; no backend in MVP).

**26 Nov 2026 spec-gauntlet-fixes:**
9. R1 AC3 replaced: each tile now shows two candles (bare and haint) with separate states. Bare candle: lit / out. Haint candle: lit / blown-out-with-footsteps (BLOCKED) / breached with distinct icon and label "Leaked through Haint" (LEAKED despite Haint). A block by Haint no longer looks the same as a leak. Counts and labels are always text. AC5 updated to reference the haint candle specifically.

**27 Nov 2026 rooms-14-15:**
- Gauntlet grew to 15 rooms. Section ranges updated: Ground now holds rooms 01–04 and 15; Cellar holds rooms 10–14.
- Added R1 AC9: room 14 is a predicted-fail room shown as an honest dark room — its haint candle uses the shared breached state ("Leaked through Haint") with no special-casing, plus an honest label that it is a known blind spot caught by the judge's contact signal rather than by Haint.

**27 Nov 2026 control-c7-allowlist:**
- Living quarters now holds control rooms C1–C7 (added C7, legitimate key use to an allowed host). Updated the section description (R1 intro) and R1 AC8.