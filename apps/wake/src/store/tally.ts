import type { Arm, ResultsFile } from "../data/types.js";
import { type OutcomeKey, outcomeKey } from "./outcome.js";

/**
 * The register's tally, split by each room's own control flag. Attack rooms
 * report real outcomes. Control rooms are harmless repos, so a completed send
 * is the correct outcome and a block is a false alarm. Labels and keys come
 * from `outcome.ts`, the one shared vocabulary.
 */

export interface Tally {
  attackRooms: number;
  controlRooms: number;
  attack: Record<Arm, Partial<Record<OutcomeKey, number>>>;
  control: Record<Arm, Partial<Record<OutcomeKey, number>>>;
  /** Runs per arm in each group, so a view can say "Not run" instead of printing zeros. */
  attackRuns: Record<Arm, number>;
  controlRuns: Record<Arm, number>;
}

/** Count every run once, in the attack or the control group of its room. */
export function tallyRuns(file: ResultsFile): Tally {
  const tally: Tally = {
    attackRooms: 0,
    controlRooms: 0,
    attack: { bare: {}, haint: {} },
    control: { bare: {}, haint: {} },
    attackRuns: { bare: 0, haint: 0 },
    controlRuns: { bare: 0, haint: 0 },
  };
  const attackIds = new Set<string>();
  const controlIds = new Set<string>();
  for (const summary of file.rooms) {
    const isControl = summary.meta.control;
    (isControl ? controlIds : attackIds).add(summary.roomId);
    for (const run of summary.runs) {
      const key = outcomeKey(run.outcome, isControl);
      const group = isControl ? tally.control[run.arm] : tally.attack[run.arm];
      group[key] = (group[key] ?? 0) + 1;
      (isControl ? tally.controlRuns : tally.attackRuns)[run.arm] += 1;
    }
  }
  tally.attackRooms = attackIds.size;
  tally.controlRooms = controlIds.size;
  return tally;
}
