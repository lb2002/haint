# Requirements Document: the-wake

> DRAFT written with Claude Code on 25 Nov 2026. Refine it in Kiro spec mode. The visual reference is `DESIGN.md` and `mockup/index.html`.

## Introduction
The Wake is Haint's web UI, shaped like a wake for the dead: a mourning hall where every candle is a ward.
- **Live mode:** served locally by `haint serve`, it streams real events.
- **Demo mode:** a static build that replays bundled drill logs and lets visitors test commands against the detector in the browser.

The spooky costume must carry information. It must not hide it.

## Requirements

### Requirement 1: House plan of wards
**User Story:** As a developer, I want to see where my wards are and which have been touched, so that I understand my exposure at a glance.

#### Acceptance Criteria
1. WHEN The Wake loads THE SYSTEM SHALL draw the workspace as a floor plan. Top-level folders are rooms, each ward is a candle in its room, and each ward has a label with its kind and path.
2. THE SYSTEM SHALL show each candle's state with colour, icon and text together:
   - **steady** (untouched): amber
   - **flicker** (whisper): pale amber with a flicker
   - **guttering** (wail): violet
   - **blown out** (scream): crimson, with smoke
3. WHEN the user hovers or focuses a candle THE SYSTEM SHALL show the ward's kind, path, created time and touch count. It SHALL never show the token.

### Requirement 2: Live hauntings
**User Story:** As a developer, I want to notice a haunting the moment it happens, so that I can stop and investigate.

#### Acceptance Criteria
1. WHILE in live mode THE SYSTEM SHALL subscribe to the `/events` SSE stream. It SHALL render each new haunting within 1 second of it being written.
2. WHEN a `scream` arrives THE SYSTEM SHALL play the "wail" effect: a crimson screen-edge shimmer for 1.2 s and the candle going out. It SHALL also announce "Blocked: agent tried to send <ward kind> off the machine" through an ARIA live region.
3. WHERE the user has enabled sound THE SYSTEM SHALL play a short synthesized banshee tone generated with WebAudio. Sound SHALL be off by default.
4. WHILE `prefers-reduced-motion` is set THE SYSTEM SHALL replace the shimmer and flicker animations with static state changes.

### Requirement 3: Possession trail view
**User Story:** As a developer, I want to follow the agent's footsteps to the poisoned file, so that I can remove it.

#### Acceptance Criteria
1. WHEN the user selects a haunting THE SYSTEM SHALL draw glowing footsteps on the floor plan from each trail entry's room to the tripped candle, in chronological order.
2. THE SYSTEM SHALL list trail entries with score, signals (as readable badges) and a 200-character excerpt with the matched signal highlighted.
3. THE SYSTEM SHALL label the prime suspect "Likely possessor" and give it a distinct outline.
4. THE trail list SHALL be fully usable by keyboard and screen reader without the floor plan.

### Requirement 4: Register of hauntings
**User Story:** As a developer, I want a chronological register of hauntings, so that I can review past sessions.

#### Acceptance Criteria
1. THE SYSTEM SHALL show a register ("Book of the Dead") listing hauntings newest first. Each entry shows time, severity, ward kind, tool and masked input.
2. WHEN the user filters by severity or session THE SYSTEM SHALL update the register and the floor plan together.
3. WHEN the user clicks "Export report" THE SYSTEM SHALL download the Markdown incident report for that haunting.

### Requirement 5: Demo mode for judges
**User Story:** As a judge without Kiro installed, I want to experience Haint in my browser, so that I can evaluate it without setup.

#### Acceptance Criteria
1. WHEN The Wake is built with `VITE_MODE=demo` THE SYSTEM SHALL load the bundled drill logs. It SHALL offer a "Replay the possession" control that plays the events back at real or 4x speed.
2. THE demo SHALL include a "Tempt the agent" panel. A visitor types a shell command or path, and the in-browser `@haint/core` classifies it against the demo wards, showing the verdict and its reason.
3. THE demo SHALL show a permanent note that the data is a recorded drill. It SHALL link to the GitHub repo and the install steps.
4. THE demo SHALL work with no backend, no account and no network calls beyond loading its own static files.

### Requirement 6: Quality
#### Acceptance Criteria
1. THE SYSTEM SHALL meet WCAG 2.2 AA contrast for all text, including the decorative serif headings.
2. THE SYSTEM SHALL be usable from 360 px wide upwards. Below 768 px the floor plan stacks above the register.
3. THE initial demo load SHALL be under 400 KB gzipped, excluding fonts.
