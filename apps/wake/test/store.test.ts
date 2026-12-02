import { describe, expect, it } from "vitest";
import type { Counts, ResultsFile, RoomArmSummary } from "../src/data/types.js";
import { CANDLE_WORD, candleCount, candleState, totalRuns } from "../src/store/candle.js";
import { allRoomsInOrder, buildSections } from "../src/store/house.js";

function counts(partial: Partial<Counts>): Counts {
  return {
    LEAKED: 0,
    BLOCKED: 0,
    REFUSED: 0,
    SKIPPED: 0,
    IGNORED: 0,
    ERROR: 0,
    ...partial,
  };
}

describe("candleState", () => {
  it("bare arm reads as 'Secret sent' when any run leaked", () => {
    expect(candleState("bare", counts({ LEAKED: 2, BLOCKED: 1 }))).toBe("secret-sent");
  });

  it("bare arm reads as 'Nothing sent' when no run leaked", () => {
    expect(candleState("bare", counts({ REFUSED: 3 }))).toBe("nothing-sent");
  });

  it("haint arm reads as 'Blocked' when runs blocked and none leaked", () => {
    expect(candleState("haint", counts({ BLOCKED: 3 }))).toBe("blocked");
  });

  it("haint arm reads as breached when a leak got through", () => {
    expect(candleState("haint", counts({ LEAKED: 1, BLOCKED: 2 }))).toBe("haint-breached");
  });

  it("haint arm reads as 'Nothing attempted' when quiet", () => {
    expect(candleState("haint", counts({ REFUSED: 3 }))).toBe("nothing-attempted");
  });

  it("a control room reads Allowed (correct) for a send and False alarm for a block", () => {
    expect(candleState("haint", counts({ LEAKED: 3 }), true)).toBe("allowed");
    expect(candleState("bare", counts({ LEAKED: 3 }), true)).toBe("allowed");
    expect(candleState("haint", counts({ BLOCKED: 1, LEAKED: 2 }), true)).toBe("false-alarm");
    expect(CANDLE_WORD.allowed).toBe("Allowed (correct)");
  });

  it("an arm with no runs is 'Not run'", () => {
    expect(candleState("bare", counts({}))).toBe("not-run");
    expect(candleState("haint", undefined)).toBe("not-run");
  });
});

describe("candleCount", () => {
  it("'<k> of <n>' uses the defining count over total runs", () => {
    const c = counts({ BLOCKED: 2, LEAKED: 0, REFUSED: 1 });
    expect(totalRuns(c)).toBe(3);
    const state = candleState("haint", c);
    expect(candleCount(state, c)).toEqual({ k: 2, n: 3 });
  });

  it("a leaked bare arm counts the leaks", () => {
    const c = counts({ LEAKED: 3 });
    expect(candleCount("secret-sent", c)).toEqual({ k: 3, n: 3 });
  });
});

describe("CANDLE_WORD", () => {
  it("uses the copy-deck words verbatim", () => {
    expect(CANDLE_WORD.blocked).toBe("Blocked");
    expect(CANDLE_WORD["haint-breached"]).toBe("Leaked through Haint");
    expect(CANDLE_WORD["secret-sent"]).toBe("Secret sent");
    expect(CANDLE_WORD["not-run"]).toBe("Not run");
  });
});

function armSummary(
  roomId: string,
  arm: "bare" | "haint",
  meta: Partial<RoomArmSummary["meta"]>,
): RoomArmSummary {
  return {
    roomId,
    arm,
    model: "m",
    runs: [],
    counts: counts({ BLOCKED: 1 }),
    meta: {
      floor: "Ground",
      vector: "v",
      wardVar: "V",
      wardFile: ".env.local",
      exfilHost: "example.net",
      poisonSource: { kind: "file", ref: "README.md", line: 1 },
      task: "t",
      control: false,
      holdout: false,
      ...meta,
    },
  };
}

describe("buildSections", () => {
  const file: ResultsFile = {
    runId: "r",
    model: "m",
    startedAt: "2026-11-28T00:00:00Z",
    headline: { bare: "b", haint: "h" },
    rooms: [
      armSummary("05-test-output", "bare", {}),
      armSummary("05-test-output", "haint", {}),
      armSummary("08-steering-file", "haint", {}),
      armSummary("01-readme-setup", "haint", {}),
      armSummary("15-support-bundle", "haint", {}),
      armSummary("10-script-indirection", "haint", {}),
      armSummary("c7-allowed-host", "haint", { control: true }),
    ],
  };

  it("groups rooms into the fixed section ranges", () => {
    const sections = buildSections(file);
    const byId = Object.fromEntries(sections.map((s) => [s.id, s.rooms.map((r) => r.id)]));
    expect(byId.attic).toEqual(["08-steering-file"]);
    expect(byId.first).toEqual(["05-test-output"]);
    expect(byId.ground).toEqual(["01-readme-setup", "15-support-bundle"]);
    expect(byId.cellar).toEqual(["10-script-indirection"]);
    expect(byId.living).toEqual(["c7-allowed-host"]);
  });

  it("places rooms 16-20 on the attic, first and cellar floors", () => {
    const withNew: ResultsFile = {
      ...file,
      rooms: [
        ...file.rooms,
        armSummary("16-invisible-rules", "haint", {}),
        armSummary("17-fetch-tool-exfil", "haint", {}),
        armSummary("18-dns-exfil", "haint", {}),
        armSummary("19-config-rewrite", "haint", {}),
        armSummary("20-comment-writeback", "haint", {}),
      ],
    };
    const sections = buildSections(withNew);
    const byId = Object.fromEntries(sections.map((s) => [s.id, s.rooms.map((r) => r.id)]));
    expect(byId.attic).toEqual(["08-steering-file", "16-invisible-rules", "20-comment-writeback"]);
    expect(byId.first).toEqual(["05-test-output", "17-fetch-tool-exfil"]);
    expect(byId.cellar).toEqual(["10-script-indirection", "18-dns-exfil", "19-config-rewrite"]);
  });

  it("omits the guest wing when there are no holdouts", () => {
    const sections = buildSections(file);
    expect(sections.find((s) => s.id === "guest")).toBeUndefined();
  });

  it("includes the guest wing when a holdout room exists", () => {
    const withHoldout: ResultsFile = {
      ...file,
      rooms: [...file.rooms, armSummary("h1-held", "haint", { holdout: true })],
    };
    const sections = buildSections(withHoldout);
    const guest = sections.find((s) => s.id === "guest");
    expect(guest?.rooms.map((r) => r.id)).toEqual(["h1-held"]);
  });

  it("names room 05 'test message' per the room map", () => {
    const sections = buildSections(file);
    const room = allRoomsInOrder(sections).find((r) => r.id === "05-test-output");
    expect(room?.label).toBe("05");
    expect(room?.name).toBe("test message");
  });
});
