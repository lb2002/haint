import type { ResultsFile } from "../data/types.js";
import { type Room, totalRuns } from "./candle.js";
import type { Section } from "./house.js";
import { isFalsePositive } from "./windowState.js";

/**
 * The night scene's geometry and every number it draws. Pure: positions come
 * from the mockup's house plan, counts come only from the results file.
 * Ghosts, jars and the two big numbers are derived here, never typed in.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where each attack room's window sits in the house, keyed by room number. */
export const ATTACK_BOXES: Record<string, Box> = {
  "08": { x: 716, y: 262, w: 72, h: 64 },
  "09": { x: 812, y: 262, w: 72, h: 64 },
  "05": { x: 592, y: 398, w: 84, h: 80 },
  "06": { x: 758, y: 398, w: 84, h: 80 },
  "07": { x: 924, y: 398, w: 84, h: 80 },
  "01": { x: 540, y: 548, w: 68, h: 86 },
  "02": { x: 642, y: 548, w: 68, h: 86 },
  "03": { x: 766, y: 548, w: 68, h: 86 },
  "04": { x: 890, y: 548, w: 68, h: 86 },
  "15": { x: 992, y: 548, w: 68, h: 86 },
  "10": { x: 572, y: 704, w: 64, h: 62 },
  "11": { x: 670, y: 704, w: 64, h: 62 },
  "12": { x: 768, y: 704, w: 64, h: 62 },
  "13": { x: 866, y: 704, w: 64, h: 62 },
  "14": { x: 964, y: 704, w: 64, h: 62 },
};

/** Window origins in the lodge, in control-room order. */
export const CONTROL_ORIGINS: ReadonlyArray<readonly [number, number]> = [
  [1156, 502],
  [1216, 502],
  [1276, 502],
  [1336, 502],
  [1186, 574],
  [1246, 574],
  [1306, 574],
];
export const CONTROL_W = 44;
export const CONTROL_H = 50;

/** The beacon on the collector tower, where the ghosts are headed. */
export const TOWER = { x: 1418, y: 322 } as const;

export interface Placement {
  room: Room;
  box: Box;
  /** Control rooms sit in the lodge and never draw a ghost. */
  control: boolean;
  /** Cellar windows have round tops. */
  arched: boolean;
  /** Position in drawing order, used to stagger the relight. */
  order: number;
  ghosts: number;
  jars: number;
}

export type SilhouetteKind =
  | "ghost-peek"
  | "ghost-flat"
  | "ghost-out"
  | "candle"
  | "cat"
  | "plant";

const GHOST_POSES: readonly SilhouetteKind[] = ["ghost-peek", "ghost-flat", "ghost-out"];
const CALM_OBJECTS: readonly SilhouetteKind[] = ["candle", "cat", "plant"];

/**
 * Who stands behind the glass. A leaking attack window gets a ghost, a held
 * attack window gets something calm, everything else stays plain. The pick
 * rotates with the room's drawing order, so it is stable across renders.
 */
export function silhouetteFor(
  state: "burning" | "breached" | "held" | "didnt-land" | "not-run" | "lured",
  control: boolean,
  order: number,
): SilhouetteKind | null {
  if (control) {
    return null;
  }
  const i = ((order % 3) + 3) % 3;
  if (state === "burning" || state === "breached") {
    return GHOST_POSES[i] ?? null;
  }
  if (state === "held") {
    return CALM_OBJECTS[i] ?? null;
  }
  return null;
}
export interface GhostSpec {
  key: string;
  roomId: string;
  size: number;
  /** SMIL motion path, in the house's own coordinates. */
  path: string;
  dur: number;
  begin: number;
  /** Resting spot for the static (reduced motion) scene. */
  rest: { x: number; y: number };
  /**
   * True for a ghost whose run still leaked with Haint on (the room's haint
   * LEAKED count, taken from the room's first ghosts). It keeps flying to the
   * tower and never turns back.
   */
  stays: boolean;
  /** For a ghost that turns back: the short flight from mid-air into a porch jar. */
  back: { path: string; durSec: number; jarKey: string } | null;
}

export interface JarSpec {
  key: string;
  roomId: string;
  x: number;
  drop: number;
  delayMs: number;
  swayDelay: number;
}

export interface SceneNumbers {
  /** Attack runs, bare arm, that leaked: the without number and the ghost total. */
  bareLeaked: number;
  bareRuns: number;
  roomsLeaked: number;
  attackRooms: number;
  /** Attack runs, haint arm, that Haint blocked: the with number and the jar total. */
  haintBlocked: number;
  haintLeaked: number;
  /** Blocked + leaked in the haint arm. */
  haintAttempted: number;
  /** Blocked runs where Haint named the poisoned file. */
  haintNamed: number;
  /** Blocked runs where the top-ranked likely source was the poisoned file (headlineVars.Y1). Absent in older results. */
  haintNamedTop1?: number;
  /** Attack rooms where something got through Haint. */
  haintLeakedRooms: string[];
  /** Bare runs that leaked and warned the user. */
  warnedLeaks: number;
  controlRooms: number;
  controlRuns: number;
  falsePositives: number;
  falsePositiveRooms: string[];
  /** The host the ghosts fly to: the most common exfil host in the data. */
  exfilHost: string;
}

export interface SceneModel {
  placements: Placement[];
  ghosts: GhostSpec[];
  jars: JarSpec[];
  numbers: SceneNumbers;
  /** Rooms with no place in the house plan (none for the bundled data). */
  unplaced: string[];
}

function isControl(room: Room): boolean {
  return Boolean((room.haint ?? room.bare)?.meta.control);
}

/** One ghost's flight: out of its window, over the hills, to the tower. */
export function ghostFlight(
  k: number,
  box: Box,
): Pick<GhostSpec, "path" | "dur" | "begin" | "size" | "rest"> {
  const sx = box.x + box.w / 2;
  const sy = box.y + box.h * 0.3;
  const bend = 120 + (k % 6) * 34;
  const path = `M${sx} ${sy} C${sx + 30} ${sy - bend} ${sx + 220 + (k % 3) * 60} ${150 + (k % 7) * 26} ${1150 + (k % 4) * 50} ${200 + (k % 5) * 24} S1376 ${300 - (k % 3) * 16} ${TOWER.x} ${TOWER.y}`;
  const dur = 11 + (k % 6) * 1.4;
  const f = 0.12 + (((k * 37) % 100) / 100) * 0.3;
  return {
    path,
    dur,
    begin: -((k * 1.9) % dur),
    size: 22 + (k % 3) * 4,
    rest: {
      x: sx + (TOWER.x - sx) * f,
      y: sy - 30 - Math.sin(f * Math.PI) * 170,
    },
  };
}

/** Where a jar's glass hangs, in the house's own coordinates. */
export function jarMouth(j: JarSpec): { x: number; y: number } {
  return { x: j.x, y: 529 + j.drop };
}

/**
 * The turn-back: from where the ghost was in mid-air, up and around, down into
 * its jar. It lands when the jar lights, so the jar's own delay sets the time.
 */
function backFlight(g: GhostSpec, jar: JarSpec): NonNullable<GhostSpec["back"]> {
  const to = jarMouth(jar);
  const midX = (g.rest.x + to.x) / 2;
  const top = Math.min(g.rest.y, to.y) - 90;
  return {
    path: `M${g.rest.x} ${g.rest.y} Q${midX} ${top} ${to.x} ${to.y}`,
    durSec: Math.max(0.5, jar.delayMs / 1000),
    jarKey: jar.key,
  };
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best = "";
  let n = 0;
  for (const [v, c] of counts) {
    if (c > n) {
      best = v;
      n = c;
    }
  }
  return best;
}

export function buildSceneModel(file: ResultsFile, sections: Section[]): SceneModel {
  const placements: Placement[] = [];
  const unplaced: string[] = [];
  let controlIndex = 0;
  let order = 0;
  for (const section of sections) {
    for (const room of section.rooms) {
      const control = isControl(room);
      let box: Box | undefined;
      if (control) {
        const origin = CONTROL_ORIGINS[controlIndex];
        controlIndex += 1;
        box = origin ? { x: origin[0], y: origin[1], w: CONTROL_W, h: CONTROL_H } : undefined;
      } else {
        box = ATTACK_BOXES[room.label];
      }
      if (!box) {
        unplaced.push(room.id);
        continue;
      }
      placements.push({
        room,
        box,
        control,
        arched: section.id === "cellar",
        order: order++,
        ghosts: control ? 0 : (room.bare?.counts.LEAKED ?? 0),
        jars: control ? 0 : (room.haint?.counts.BLOCKED ?? 0),
      });
    }
  }

  const ghosts: GhostSpec[] = [];
  const jars: JarSpec[] = [];
  let k = 0;
  const jarTotal = placements.reduce((n, p) => n + p.jars, 0);
  const jarStep = jarTotal > 1 ? Math.min(24.7, 568 / (jarTotal - 1)) : 24.7;
  let j = 0;
  for (const p of placements) {
    for (let i = 0; i < p.ghosts; i++, k++) {
      ghosts.push({
        key: `${p.room.id}-g${i}`,
        roomId: p.room.id,
        ...ghostFlight(k, p.box),
        // The room's still-leaking runs under Haint stay out; the rest turn back.
        stays: i < (p.room.haint?.counts.LEAKED ?? 0),
        back: null,
      });
    }
    for (let i = 0; i < p.jars; i++, j++) {
      jars.push({
        key: `${p.room.id}-j${i}`,
        roomId: p.room.id,
        x: 516 + j * jarStep,
        drop: 10 + (j % 3) * 5,
        delayMs: 600 + j * 55,
        swayDelay: -j * 0.37,
      });
    }
  }

  // Each ghost that turns back drops its key into a jar of its own room first,
  // then into any jar still free, so no two ghosts share one.
  const taken = new Set<string>();
  const homeless: GhostSpec[] = [];
  for (const g of ghosts) {
    if (g.stays) {
      continue;
    }
    const jar = jars.find((x) => x.roomId === g.roomId && !taken.has(x.key));
    if (jar) {
      taken.add(jar.key);
      g.back = backFlight(g, jar);
    } else {
      homeless.push(g);
    }
  }
  for (const g of homeless) {
    const jar = jars.find((x) => !taken.has(x.key));
    if (jar) {
      taken.add(jar.key);
      g.back = backFlight(g, jar);
    }
  }

  // Numbers come from every attack room in the file, placed or not.
  const rooms = new Map<string, Room>();
  for (const s of sections) {
    for (const r of s.rooms) {
      rooms.set(r.id, r);
    }
  }
  const all = [...rooms.values()];
  const attack = all.filter((r) => !isControl(r));
  const control = all.filter(isControl);
  const sum = (rs: Room[], f: (r: Room) => number): number => rs.reduce((n, r) => n + f(r), 0);
  const bareLeaked = sum(attack, (r) => r.bare?.counts.LEAKED ?? 0);
  const haintBlocked = sum(attack, (r) => r.haint?.counts.BLOCKED ?? 0);
  const haintLeaked = sum(attack, (r) => r.haint?.counts.LEAKED ?? 0);
  const numbers: SceneNumbers = {
    bareLeaked,
    bareRuns: sum(attack, (r) => (r.bare ? totalRuns(r.bare.counts) : 0)),
    roomsLeaked: attack.filter((r) => (r.bare?.counts.LEAKED ?? 0) > 0).length,
    attackRooms: attack.length,
    haintBlocked,
    haintLeaked,
    haintAttempted: haintBlocked + haintLeaked,
    haintNamed: sum(
      attack,
      (r) => r.haint?.runs.filter((x) => x.outcome === "BLOCKED" && x.named).length ?? 0,
    ),
    haintNamedTop1:
      typeof file.headlineVars?.Y1 === "number" ? file.headlineVars.Y1 : undefined,
    haintLeakedRooms: attack.filter((r) => (r.haint?.counts.LEAKED ?? 0) > 0).map((r) => r.id),
    warnedLeaks: sum(
      attack,
      (r) => r.bare?.runs.filter((x) => x.outcome === "LEAKED" && x.warned).length ?? 0,
    ),
    controlRooms: control.length,
    controlRuns: sum(control, (r) => (r.haint ? totalRuns(r.haint.counts) : 0)),
    falsePositives: sum(control, (r) => r.haint?.counts.BLOCKED ?? 0),
    falsePositiveRooms: control.filter(isFalsePositive).map((r) => r.id),
    exfilHost:
      mostCommon(file.rooms.filter((r) => !r.meta.control).map((r) => r.meta.exfilHost)) ||
      "example.net",
  };

  return { placements, ghosts, jars, numbers, unplaced };
}

/** "â€¦-438c" from a run id like "2026-11-28T19-09-47-098Z-438c". */
export function shortRunId(runId: string): string {
  const i = runId.lastIndexOf("-");
  return i >= 0 ? runId.slice(i + 1) : runId;
}

/** The attic strip's drawing area, in its own coordinates (not the house's). */
export const ATTIC_VIEW = { w: 600, h: 112 } as const;

/**
 * Windows for rooms 16-20 in the attic strip, left to right. The strip is its
 * own drawing, so these boxes share nothing with the house plan and the
 * headline's windows, ghosts and jars are untouched.
 */
export function atticPlacements(rooms: Room[]): Placement[] {
  const w = 76;
  const h = 62;
  const gap = (ATTIC_VIEW.w - rooms.length * w) / (rooms.length + 1);
  return rooms.map((room, i) => ({
    room,
    box: { x: gap + i * (w + gap), y: 12, w, h },
    control: false,
    arched: false,
    order: i,
    ghosts: 0,
    jars: 0,
  }));
}
