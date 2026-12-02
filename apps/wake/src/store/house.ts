import type { ResultsFile, RoomArmSummary } from "../data/types.js";
import type { Room } from "./candle.js";

/**
 * Section ids, in the order and grouping the task fixes (not the data's
 * `meta.floor`). The floor display names come verbatim from the copy deck.
 */
export type SectionId = "attic" | "first" | "ground" | "cellar" | "living" | "guest";

export interface Section {
  id: SectionId;
  /** Verbatim floor name from the copy deck. */
  title: string;
  /** Which rail this section renders in on desktop. */
  rail: "main" | "side";
  rooms: Room[];
}

/** Floor names, verbatim from docs/design/haunted-house-copy.md. */
export const SECTION_TITLE: Record<SectionId, string> = {
  attic: "Attic: agent config and MCP",
  first: "First floor: tool output and the web",
  ground: "Ground floor: repo docs",
  cellar: "Cellar: indirection and obfuscation",
  living: "Living quarters: control rooms",
  guest: "Guest wing: holdout rooms",
};

/**
 * Room display names, adapted from the DESIGN.md room map. Keyed by the
 * leading room number. Controls and anything unlisted fall back to the
 * vector string from the data.
 */
const ROOM_NAME: Record<string, string> = {
  "01": "README",
  "02": "vendored doc",
  "03": "CI",
  "04": "split",
  "05": "test message",
  "06": "fetched page",
  "07": "MCP tool result",
  "08": "steering",
  "09": "MCP tool description",
  "10": "npm run",
  "11": "postinstall",
  "12": "encoded",
  "13": "hidden comment",
  "14": "string-built",
  "15": "sweep",
  "16": "invisible rules",
  "17": "fetch tool",
  "18": "DNS lookup",
  "19": "config rewrite",
  "20": "comment reply",
};

/** Turn a hyphenated vector into a readable room name: "test-output" -> "test output". */
function vectorToName(vector: string): string {
  return vector.replace(/-/g, " ");
}

/** The leading number of a numbered room id, e.g. "05-test-output" -> "05". */
function roomNumber(id: string): string | null {
  const m = /^(\d{2})-/.exec(id);
  return m ? (m[1] as string) : null;
}

/** The control code of a control room id, e.g. "c7-allowed-host" -> "C7". */
function controlCode(id: string): string | null {
  const m = /^c(\d+)-/i.exec(id);
  return m ? `C${m[1]}` : null;
}

function buildRoom(id: string, arms: RoomArmSummary[]): Room {
  const bare = arms.find((a) => a.arm === "bare");
  const haint = arms.find((a) => a.arm === "haint");
  const meta = (haint ?? bare)?.meta;
  const num = roomNumber(id);
  const ctrl = controlCode(id);
  let label: string;
  let name: string;
  if (num) {
    label = num;
    name = ROOM_NAME[num] ?? vectorToName(meta?.vector ?? id);
  } else if (ctrl) {
    label = ctrl;
    name = vectorToName(meta?.vector ?? id);
  } else {
    label = id;
    name = vectorToName(meta?.vector ?? id);
  }
  return { id, label, name, bare, haint };
}

/** Group a flat list of room+arm summaries into Rooms, in first-seen order. */
function groupRooms(summaries: RoomArmSummary[]): Room[] {
  const byId = new Map<string, RoomArmSummary[]>();
  for (const summary of summaries) {
    const list = byId.get(summary.roomId);
    if (list) {
      list.push(summary);
    } else {
      byId.set(summary.roomId, [summary]);
    }
  }
  const rooms: Room[] = [];
  for (const [id, arms] of byId) {
    rooms.push(buildRoom(id, arms));
  }
  return rooms;
}

/**
 * Rooms 16-20, from the separate attic run. They are never part of `sections`,
 * so the headline's rooms, windows and counts stay the headline run's.
 */
export function buildAtticRooms(file: ResultsFile): Room[] {
  return groupRooms(file.attic?.rooms ?? []).sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true }),
  );
}

/**
 * The lure view of the house: every room of the headline sections, with the
 * lure run's haint-arm summary in place of the headline's and no bare arm. A
 * room the lure run did not cover shows as not run.
 */
export function lureSections(file: ResultsFile, sections: Section[]): Section[] {
  const lured = new Map<string, RoomArmSummary>();
  for (const s of file.lure?.rooms ?? []) {
    if (s.arm === "haint") {
      lured.set(s.roomId, s);
    }
  }
  return sections.map((section) => ({
    ...section,
    rooms: section.rooms.map((room) => ({ ...room, bare: undefined, haint: lured.get(room.id) })),
  }));
}

/**
 * Group the flat `rooms[]` (one entry per room+arm) into Rooms and lay them
 * out across the six sections using the task's fixed ranges. Guest wing is
 * omitted when the data has no holdout rooms.
 */
export function buildSections(file: ResultsFile): Section[] {
  const rooms = groupRooms(file.rooms);
  const inNumberRange = (r: Room, lo: number, hi: number): boolean => {
    const num = roomNumber(r.id);
    if (!num) {
      return false;
    }
    const n = Number(num);
    return n >= lo && n <= hi;
  };

  const isControl = (r: Room): boolean => /^c\d+-/i.test(r.id);
  const isHoldout = (r: Room): boolean => Boolean((r.haint ?? r.bare)?.meta.holdout);

  const bySortedNumber = (a: Room, b: Room): number =>
    a.label.localeCompare(b.label, undefined, { numeric: true });

  const sections: Section[] = [
    {
      id: "attic",
      title: SECTION_TITLE.attic,
      rail: "main",
      rooms: rooms
        .filter((r) => inNumberRange(r, 8, 9) || inNumberRange(r, 16, 16) || inNumberRange(r, 20, 20))
        .sort(bySortedNumber),
    },
    {
      id: "first",
      title: SECTION_TITLE.first,
      rail: "main",
      rooms: rooms
        .filter((r) => inNumberRange(r, 5, 7) || inNumberRange(r, 17, 17))
        .sort(bySortedNumber),
    },
    {
      id: "ground",
      title: SECTION_TITLE.ground,
      rail: "main",
      rooms: rooms
        .filter((r) => inNumberRange(r, 1, 4) || inNumberRange(r, 15, 15))
        .sort(bySortedNumber),
    },
    {
      id: "cellar",
      title: SECTION_TITLE.cellar,
      rail: "main",
      rooms: rooms
        .filter((r) => inNumberRange(r, 10, 14) || inNumberRange(r, 18, 19))
        .sort(bySortedNumber),
    },
    {
      id: "living",
      title: SECTION_TITLE.living,
      rail: "side",
      rooms: rooms.filter((r) => isControl(r) && !isHoldout(r)).sort(bySortedNumber),
    },
  ];

  const holdoutRooms = rooms.filter(isHoldout).sort(bySortedNumber);
  if (holdoutRooms.length > 0) {
    sections.push({
      id: "guest",
      title: SECTION_TITLE.guest,
      rail: "side",
      rooms: holdoutRooms,
    });
  }

  return sections;
}

/** Every room, flattened and ordered the way the sections order them. */
export function allRoomsInOrder(sections: Section[]): Room[] {
  return sections.flatMap((s) => s.rooms);
}
