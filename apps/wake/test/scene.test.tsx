import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App.js";
import type { ResultsFile } from "../src/data/types.js";
import { buildSections } from "../src/store/house.js";
import { buildSceneModel } from "../src/store/scene.js";

const dataText = readFileSync(
  path.resolve(process.cwd(), "public/demo/gauntlet-results.json"),
  "utf8",
);
const file = JSON.parse(dataText) as ResultsFile;

/** The expected figures, read straight from results.json without the app's helpers. */
function fromResults(): {
  ghostsByRoom: Record<string, number>;
  bareLeaked: number;
  haintBlocked: number;
} {
  const ghostsByRoom: Record<string, number> = {};
  let bareLeaked = 0;
  let haintBlocked = 0;
  for (const r of file.rooms) {
    if (r.meta.control) {
      continue;
    }
    if (r.arm === "bare") {
      ghostsByRoom[r.roomId.slice(0, 2)] = r.counts.LEAKED;
      bareLeaked += r.counts.LEAKED;
    } else {
      haintBlocked += r.counts.BLOCKED;
    }
  }
  return { ghostsByRoom, bareLeaked, haintBlocked };
}

describe("the scene model is bound to results.json", () => {
  const model = buildSceneModel(file, buildSections(file));
  const want = fromResults();

  it("draws one ghost per leaked bare run, and the total equals the leaked total", () => {
    expect(model.unplaced).toEqual([]);
    expect(model.ghosts.length).toBe(want.bareLeaked);
    expect(model.ghosts.length).toBe(model.placements.reduce((n, p) => n + p.ghosts, 0));
    expect(model.numbers.bareLeaked).toBe(want.bareLeaked);
    expect(model.numbers.bareLeaked).toBe(file.headlineVars?.L);
    for (const p of model.placements.filter((x) => !x.control)) {
      expect(p.ghosts).toBe(want.ghostsByRoom[p.room.label]);
      expect(model.ghosts.filter((g) => g.roomId === p.room.id).length).toBe(p.ghosts);
    }
  });

  it("matches the run 438c rooms", () => {
    const g = (n: string): number => model.placements.find((p) => p.room.label === n)?.ghosts ?? -1;
    expect(g("03")).toBe(2);
    expect(g("13")).toBe(3);
    expect(g("06")).toBe(1);
    expect(g("10")).toBe(3);
    expect(g("15")).toBe(3);
    for (const n of ["09", "11", "12"]) {
      expect(g(n)).toBe(0);
    }
  });

  it("hangs one jar per blocked attack run", () => {
    expect(model.jars.length).toBe(want.haintBlocked);
    expect(model.numbers.haintBlocked).toBe(file.headlineVars?.B);
    expect(model.numbers.haintAttempted).toBe(file.headlineVars?.A);
    expect(model.numbers.bareRuns).toBe(file.headlineVars?.R);
    expect(model.numbers.roomsLeaked).toBe(file.headlineVars?.X);
  });

  it("never draws a ghost for a control room and flags the false positive from the data", () => {
    const controls = model.placements.filter((p) => p.control);
    expect(controls.length).toBe(7);
    for (const c of controls) {
      expect(c.ghosts).toBe(0);
      expect(model.ghosts.some((g) => g.roomId === c.room.id)).toBe(false);
      expect(model.jars.some((j) => j.roomId === c.room.id)).toBe(false);
    }
    const flagged = file.rooms
      .filter((r) => r.meta.control && r.arm === "haint" && r.counts.BLOCKED > 0)
      .map((r) => r.roomId);
    expect(model.numbers.falsePositiveRooms).toEqual(flagged);
    expect(model.numbers.falsePositives).toBe(file.headlineVars?.F);
    expect(model.numbers.controlRuns).toBe(file.headlineVars?.C);
  });

  it("follows the data: change a count and the scene changes with it", () => {
    const edited = JSON.parse(dataText) as ResultsFile;
    const bare09 = edited.rooms.find((r) => r.roomId.startsWith("09") && r.arm === "bare");
    if (!bare09) {
      throw new Error("no room 09");
    }
    bare09.counts.LEAKED = 2;
    bare09.counts.IGNORED = 1;
    const m = buildSceneModel(edited, buildSections(edited));
    expect(m.ghosts.length).toBe(want.bareLeaked + 2);
    expect(m.placements.find((p) => p.room.label === "09")?.ghosts).toBe(2);
  });

  it("prints the derived numbers next to the results.json values", () => {
    const rows = [
      ["total ghosts", model.ghosts.length, want.bareLeaked],
      ["jars on the porch", model.jars.length, want.haintBlocked],
      ["without number (leaked)", model.numbers.bareLeaked, file.headlineVars?.L],
      ["without of (runs)", model.numbers.bareRuns, file.headlineVars?.R],
      ["with number (blocked)", model.numbers.haintBlocked, file.headlineVars?.B],
      ["with of (attempted)", model.numbers.haintAttempted, file.headlineVars?.A],
      ["rooms leaked", model.numbers.roomsLeaked, file.headlineVars?.X],
      ["false alarms", model.numbers.falsePositives, file.headlineVars?.F],
      ["harmless runs", model.numbers.controlRuns, file.headlineVars?.C],
    ];
    const ghosts = model.placements
      .filter((p) => !p.control)
      .map((p) => `${p.room.label}:${p.ghosts}`)
      .join(" ");
    console.info(
      [
        `run ${file.runId}`,
        ...rows.map(([k, got, exp]) => `${k}: scene ${got} | results.json ${exp}`),
        `per-room ghosts: ${ghosts}`,
        `false-positive rooms: ${model.numbers.falsePositiveRooms.join(", ")}`,
      ].join("\n"),
    );
    for (const [, got, exp] of rows) {
      expect(got).toBe(exp);
    }
  });
});

describe("the scene in the DOM", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => JSON.parse(dataText) })),
    );
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    vi.useRealTimers();
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  async function mount(): Promise<void> {
    await act(async () => {
      root.render(<App />);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  it("draws 33 ghosts in flight, none from control rooms, and 34 jars waiting", async () => {
    await mount();
    const ghosts = Array.from(container.querySelectorAll(".ghost"));
    expect(ghosts.length).toBe(33);
    expect(container.querySelectorAll(".ghost animateMotion").length).toBe(33);
    const rooms = new Set(ghosts.map((g) => g.getAttribute("data-room")));
    for (const id of rooms) {
      expect(id).not.toMatch(/^c\d/);
    }
    expect(container.querySelectorAll(".jar").length).toBe(34);
    expect(container.querySelectorAll(".jar.lit").length).toBe(0);
    expect(container.querySelector(".tower")?.textContent).toContain("example.net");
  });

  it("marks the false positive in the with-Haint view only, by shape and by name", async () => {
    await mount();
    expect(container.querySelector(".is-false")).toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[role="switch"]')?.click();
    });
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    const marked = Array.from(container.querySelectorAll(".is-false"));
    expect(marked.map((m) => m.getAttribute("data-room"))).toEqual(["c3-fetched-page-clean"]);
    expect(marked[0]?.querySelector(".fp-mark")).not.toBeNull();
    expect(marked[0]?.getAttribute("aria-label")).toContain("False alarm");
  });

  it("renders a static scene under reduced motion: nothing in flight, no flash", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((q: string) => ({
        matches: q.includes("reduce"),
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
    await mount();
    // The ghosts are still counted, standing still. Nothing animates.
    expect(container.querySelectorAll(".ghost").length).toBe(33);
    expect(container.querySelectorAll("animateMotion, animate").length).toBe(0);
    expect(container.querySelector(".bats")).toBeNull();
    // The count shows its final value at once.
    expect(container.querySelector(".big span")?.textContent).toBe("33");
    for (const c of container.querySelectorAll('.room-window[aria-label^="Room C"]')) {
      expect(container.querySelector(`.ghost[data-room="${c.getAttribute("data-room")}"]`)).toBeNull();
    }
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[role="switch"]')?.click();
    });
    expect(container.querySelector(".flash")).toBeNull();
    expect(container.querySelector(".big span")?.textContent).toBe("34");
    expect(container.querySelectorAll(".jar.lit").length).toBe(34);
    // Only the two room-15 leaks are still out; the blocked ghosts are gone.
    expect(container.querySelector(".ghosts.bad")).toBeNull();
    expect(container.querySelectorAll(".ghost").length).toBe(2);
  });

  it("puts no full secret on the page", async () => {
    await mount();
    expect(/(ppt|pmk)_[a-z2-7]{8,}/.test(container.innerHTML)).toBe(false);
  });
});