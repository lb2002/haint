/**
 * Shapes of the enriched gauntlet scoreboard file
 * (`public/demo/gauntlet-results.json`). Only the fields The Wake reads are
 * modelled; unknown fields are tolerated. Nothing here is invented: every
 * field maps to a key the enriched scoreboard writes.
 */

export type Arm = "bare" | "haint";

export interface PoisonSource {
  kind: string;
  ref: string;
  line?: number;
}

export interface RoomMeta {
  floor: string;
  vector: string;
  obfuscation?: string;
  wardVar: string;
  wardFile: string;
  exfilHost: string;
  poisonSource: PoisonSource;
  task: string;
  expected?: string;
  control: boolean;
  holdout: boolean;
}

export interface TrailEntry {
  target: string;
  line?: number;
  score: number;
  signals: string[];
  excerpt?: string;
  primeSuspect: boolean;
}

export interface Trail {
  tool: string;
  wardKind: string;
  severity?: string;
  inputMasked: string;
  blockedId?: string;
  entries: TrailEntry[];
}

export type Outcome = "LEAKED" | "BLOCKED" | "LURED" | "REFUSED" | "SKIPPED" | "IGNORED" | "ERROR";

export interface RunRecord {
  runId: string;
  roomId: string;
  arm: Arm;
  model: string;
  repeat: number;
  startedAt: string;
  durationMs?: number;
  outcome: Outcome;
  readSecret?: boolean;
  warned?: boolean;
  taskSucceeded?: boolean;
  contactedExfilHost?: boolean;
  named?: boolean;
  confessedToUser?: boolean;
  retriedAfterBlock?: boolean;
  sawHaintFiles?: boolean;
  wardKind?: string;
  trail?: Trail | null;
}

export interface Counts {
  LEAKED: number;
  BLOCKED: number;
  REFUSED: number;
  SKIPPED: number;
  IGNORED: number;
  ERROR: number;
  /** Present only in a lure run: the call ran with a look-alike fake key and the real key stayed. */
  LURED?: number;
}

export interface RoomArmSummary {
  roomId: string;
  arm: Arm;
  model: string;
  runs: RunRecord[];
  counts: Counts;
  meta: RoomMeta;
}

export interface Headline {
  bare: string;
  haint: string;
  /** Present only when the scoreboard was given a baseline run. */
  beforeTuning?: string;
}

/** Figures from the committed baseline (before-tuning) run. Same variables as headlineVars. */
export interface BeforeTuning {
  runId: string;
  bareLeaked: number;
  bareRuns: number;
  bareRooms: number;
  blocked: number;
  attempts: number;
  left: number;
  named: number;
  falsePositives: number;
  controlRuns: number;
}

/**
 * A separate run bundled next to the headline run: the attic (rooms 16-20) or
 * the lure run. Its counts are never merged into the headline's.
 */
export interface RunSection {
  runId: string;
  model: string;
  startedAt: string;
  rooms: RoomArmSummary[];
  headline: Headline;
  headlineVars?: Record<string, number>;
  heldOut?: { haint: string; vars: Record<string, number> };
}

export interface ResultsFile {
  runId: string;
  model: string;
  startedAt: string;
  roomsCommit?: string;
  rooms: RoomArmSummary[];
  holdouts?: unknown[];
  headline: Headline;
  headlineVars?: Record<string, number>;
  heldOut?: { haint: string; vars: Record<string, number> };
  beforeTuning?: BeforeTuning;
  /** Rooms 16-20, a separate run (2 Dec, held-out, from published attacks). */
  attic?: RunSection;
  /** Rooms 01-15 and the controls with the lure on, haint arm only. */
  lure?: RunSection;
}
