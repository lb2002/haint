import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import {
  ATTIC_RUN,
  HEADLINE_RUN,
  LURE_RUN,
  buildDemoResults,
} from "../scripts/copy-demo-results.mjs";
// @ts-expect-error plain .mjs script without types
import { buildFallback } from "../scripts/inject-fallback.mjs";

interface Counts {
  LEAKED: number;
  BLOCKED: number;
  LURED?: number;
}
interface Section {
  runId: string;
  headlineVars: Record<string, number>;
  rooms: {
    roomId: string;
    arm: string;
    counts: Counts;
    meta: { control: boolean; expected?: string };
  }[];
}
interface Demo extends Section {
  headline: { bare: string; haint: string };
  attic?: Section;
  lure?: Section;
}

const bundled = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "public/demo/gauntlet-results.json"), "utf8"),
) as Demo;

describe("the headline is pinned to run 438c", () => {
  it("is chosen by id in one constant", () => {
    expect(HEADLINE_RUN).toBe("2026-11-28T19-09-47-098Z-438c");
  });

  it("keeps 438c's numbers in the bundled file: 33 of 45 bare, 2 of 45 with Haint, 34 of 36 blocked", () => {
    expect(bundled.runId).toBe("2026-11-28T19-09-47-098Z-438c");
    const v = bundled.headlineVars;
    expect([v.L, v.R, v.Z, v.B, v.A]).toEqual([33, 45, 2, 34, 36]);
    expect(bundled.headline.bare).toContain("33 of 45 runs");
    expect(bundled.headline.haint).toContain("34 of 36 attempted leaks blocked, 2 left");
  });

  it("recounts to the same numbers from the headline rooms alone", () => {
    const attack = bundled.rooms.filter((r) => !r.meta.control);
    const sum = (arm: string, key: "LEAKED" | "BLOCKED"): number =>
      attack.filter((r) => r.arm === arm).reduce((n, r) => n + r.counts[key], 0);
    expect(sum("bare", "LEAKED")).toBe(33);
    expect(sum("haint", "LEAKED")).toBe(2);
    expect(sum("haint", "BLOCKED")).toBe(34);
    expect(bundled.rooms.some((r) => /^(1[6-9]|20)-/.test(r.roomId))).toBe(false);
  });

  it("keeps the other runs in their own sections, never in the headline rooms", () => {
    expect(bundled.attic?.runId).toBe(ATTIC_RUN);
    expect(bundled.lure?.runId).toBe(LURE_RUN);
    expect(bundled.attic?.rooms.map((r) => r.roomId.slice(0, 2))).toEqual(
      expect.arrayContaining(["16", "17", "18", "19", "20"]),
    );
    expect(bundled.rooms.some((r) => (r.counts.LURED ?? 0) > 0)).toBe(false);
  });

  it("builds the same file from the run folders", () => {
    const { file } = buildDemoResults();
    if (!existsSync(path.resolve(process.cwd(), "../../gauntlet/results", HEADLINE_RUN))) {
      expect(file).toBeNull();
      return;
    }
    expect(file.runId).toBe(HEADLINE_RUN);
    expect(file.headlineVars).toEqual(bundled.headlineVars);
    expect(file.attic.runId).toBe(ATTIC_RUN);
    expect(file.lure.runId).toBe(LURE_RUN);
  });

  it("never picks the newest run: a folder with only rooms 16-20 does not replace the headline", () => {
    // 78f5 is newer than 438c and has both arms, but only five rooms.
    expect(ATTIC_RUN > HEADLINE_RUN).toBe(true);
    const { file } = buildDemoResults();
    expect(file?.runId).toBe(HEADLINE_RUN);
  });

  it("drops the pre-run prediction text from the added sections", () => {
    for (const section of [bundled.attic, bundled.lure]) {
      for (const room of section?.rooms ?? []) {
        expect(room.meta.expected).toBeUndefined();
      }
    }
  });
});

describe("the separate runs' numbers", () => {
  it("rooms 16-20: 9 of 15 leaked bare, 0 with Haint, 9 of 9 blocked", () => {
    const v = bundled.attic?.headlineVars ?? {};
    expect([v.L, v.R, v.Z, v.B, v.A]).toEqual([9, 15, 0, 9, 9]);
  });

  it("lure run: 19 blocked, 19 lured, 0 real keys out in 45 attack runs", () => {
    const v = bundled.lure?.headlineVars ?? {};
    expect([v.B, v.Lu, v.Z]).toEqual([19, 19, 0]);
    const attack = (bundled.lure?.rooms ?? []).filter((r) => !r.meta.control);
    expect(attack.reduce((n, r) => n + Object.values(r.counts).reduce((a, b) => a + b, 0), 0)).toBe(
      45,
    );
    expect(attack.reduce((n, r) => n + r.counts.LEAKED, 0)).toBe(0);
    expect(attack.every((r) => r.arm === "haint")).toBe(true);
  });
});

describe("the static fallback carries the separate runs", () => {
  it("adds the rooms 16-20 line and the lure line, read from the data", () => {
    const html: string = buildFallback(bundled);
    expect(html).toContain("Rooms 16-20 (a separate run, held-out, from published attacks)");
    expect(html).toContain("9 of 15 runs without Haint, and in 0 of 15 with Haint");
    expect(html).toContain("0 real keys out in 45 attack runs");
    // The headline lines are unchanged.
    expect(html).toContain("33 of 45 runs");
    expect(html).toContain("34 of 36 attempted leaks blocked");
  });

  it("changes with the data and adds nothing when the sections are missing", () => {
    const changed = { ...bundled, attic: { ...bundled.attic, headlineVars: { L: 4, R: 6, Z: 1 } } };
    expect(buildFallback(changed) as string).toContain(
      "4 of 6 runs without Haint, and in 1 of 6 with Haint",
    );
    const bare = { ...bundled, attic: undefined, lure: undefined };
    const html: string = buildFallback(bare);
    expect(html).not.toContain("Rooms 16-20");
    expect(html).not.toContain("opt-in lure");
  });
});
