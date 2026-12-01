import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App.js";
import type { ResultsFile } from "../src/data/types.js";
import { GUIDE_KEY, SOUND_KEY } from "../src/store/prefs.js";

const dataText = readFileSync(
  path.resolve(process.cwd(), "public/demo/gauntlet-results.json"),
  "utf8",
);
const data = JSON.parse(dataText) as ResultsFile;

/** The numbers the page must show, worked out from the data and nothing else. */
function expected(): { bareLeaked: number; haintLeaked: number; haintBlocked: number; leakRooms: string[] } {
  const attack = data.rooms.filter((r) => !r.meta.control);
  const sum = (arm: "bare" | "haint", k: "LEAKED" | "BLOCKED"): number =>
    attack.filter((r) => r.arm === arm).reduce((n, r) => n + r.counts[k], 0);
  return {
    bareLeaked: sum("bare", "LEAKED"),
    haintLeaked: sum("haint", "LEAKED"),
    haintBlocked: sum("haint", "BLOCKED"),
    leakRooms: attack
      .filter((r) => r.arm === "haint" && r.counts.LEAKED > 0)
      .map((r) => r.roomId.slice(0, 2)),
  };
}

let container: HTMLDivElement;
let root: Root;

async function mount(): Promise<void> {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<App />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function unmount(): void {
  act(() => root.unmount());
  container.remove();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => JSON.parse(dataText) })),
  );
});

afterEach(() => {
  vi.useRealTimers();
  unmount();
  vi.unstubAllGlobals();
});

function theSwitch(): HTMLButtonElement {
  const b = container.querySelector<HTMLButtonElement>('button[role="switch"]');
  if (!b) {
    throw new Error("no switch");
  }
  return b;
}

async function flip(): Promise<void> {
  await act(async () => {
    theSwitch().click();
  });
  await act(async () => {
    vi.advanceTimersByTime(200);
  });
}

async function settle(): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(3500);
  });
}

describe("the example.net counter", () => {
  it("reads the bare leaks, then only the leaks Haint missed, from the data", async () => {
    await mount();
    const want = expected();
    const counter = container.querySelector(".reach");
    expect(counter?.textContent).toContain("reached example.net:");
    expect(counter?.getAttribute("data-count-to")).toBe(String(want.bareLeaked));
    expect(want.bareLeaked).toBe(33);
    expect(container.textContent).toContain(`Reached example.net: ${want.bareLeaked} runs.`);

    await flip();
    expect(container.querySelector(".reach")?.getAttribute("data-count-to")).toBe(
      String(want.haintLeaked),
    );
    expect(want.haintLeaked).toBe(2);
    expect(container.textContent).toContain(`Reached example.net: ${want.haintLeaked} runs.`);
  });
});

describe("the flip", () => {
  it("turns blocked ghosts back into jars and leaves the room-15 leaks flying", async () => {
    await mount();
    const want = expected();
    await flip();

    // The ghosts that turn back: one per blocked ghost, none from a leaking room's kept runs.
    const turning = Array.from(container.querySelectorAll(".ghosts.returning .ghost"));
    const stay = Array.from(container.querySelectorAll(".ghosts.stay .ghost"));
    expect(stay.length).toBe(want.haintLeaked);
    expect(turning.length).toBe(want.bareLeaked - want.haintLeaked);
    for (const g of stay) {
      expect(want.leakRooms.some((r) => (g.getAttribute("data-room") ?? "").startsWith(r))).toBe(true);
      expect(g.hasAttribute("data-jar")).toBe(false);
    }
    // Every ghost that turns back lands in a different jar.
    const jars = turning.map((g) => g.getAttribute("data-jar"));
    expect(new Set(jars).size).toBe(jars.length);

    await settle();
    // One jar per blocked run. The two leaks that got through are not among them.
    expect(container.querySelectorAll(".jar.lit").length).toBe(want.haintBlocked);
    expect(container.querySelector(".big")?.getAttribute("data-count-to")).toBe(
      String(want.haintBlocked),
    );
    expect(container.querySelectorAll(".ghosts.stay .ghost").length).toBe(want.haintLeaked);
    expect(container.querySelector(".ghosts.returning")).toBeNull();
    expect(container.querySelector(".tower")).not.toBeNull();
  });

  it("shows the resting end state at once under reduced motion", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q.includes("prefers-reduced-motion"),
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as never;
    try {
      await mount();
      await act(async () => {
        theSwitch().click();
      });
      const want = expected();
      expect(container.querySelector(".flash")).toBeNull();
      expect(container.querySelector(".ghosts.returning")).toBeNull();
      expect(container.querySelectorAll(".jar.lit").length).toBe(want.haintBlocked);
      expect(container.querySelectorAll(".ghost").length).toBe(want.haintLeaked);
    } finally {
      window.matchMedia = original;
    }
  });
});

describe("the first-run guide", () => {
  it("is dismissed by the first switch flip, with no button press", async () => {
    await mount();
    expect(container.querySelector(".guide")).not.toBeNull();
    await act(async () => {
      theSwitch().click();
    });
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(container.querySelector(".guide")).toBeNull();
    expect(window.localStorage.getItem(GUIDE_KEY)).toBe("1");
  });

  it("shows on a first visit, and never again once dismissed", async () => {
    await mount();
    expect(container.querySelector(".guide")?.textContent).toContain(
      "Flip the switch to turn Haint on; click a window to see what possessed that room.",
    );
    // It does not block the view.
    expect(container.querySelector(".stage")).not.toBeNull();

    await act(async () => {
      container.querySelector<HTMLButtonElement>(".guide button")?.click();
    });
    expect(container.querySelector(".guide")).toBeNull();
    expect(window.localStorage.getItem(GUIDE_KEY)).toBe("1");

    unmount();
    await mount();
    expect(container.querySelector(".guide")).toBeNull();
  });

  it("stays away for returning visitors", async () => {
    window.localStorage.setItem(GUIDE_KEY, "1");
    await mount();
    expect(container.querySelector(".guide")).toBeNull();
  });

  it("stays away under reduced motion", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q.includes("prefers-reduced-motion"),
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as never;
    try {
      await mount();
      expect(container.querySelector(".guide")).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });
});

describe("the sound toggle", () => {
  function toggle(): HTMLButtonElement {
    const b = container.querySelector<HTMLButtonElement>("button.sound-toggle");
    if (!b) {
      throw new Error("no sound toggle");
    }
    return b;
  }

  it("is off by default, with an accessible label, and silent", async () => {
    const made = vi.fn();
    vi.stubGlobal("AudioContext", made);
    await mount();
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    expect(toggle().textContent).toContain("Sound");
    await flip();
    expect(made).not.toHaveBeenCalled();
  });

  it("persists the choice and plays only once on", async () => {
    const start = vi.fn();
    class FakeAudio {
      currentTime = 0;
      state = "running";
      destination = {};
      createOscillator() {
        return {
          type: "",
          frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
          start,
          stop() {},
        };
      }
      createGain() {
        return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
      }
    }
    vi.stubGlobal("AudioContext", FakeAudio);
    await mount();
    await act(async () => {
      toggle().click();
    });
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    expect(window.localStorage.getItem(SOUND_KEY)).toBe("on");
    expect(start).toHaveBeenCalled();

    // A fresh load remembers it.
    unmount();
    await mount();
    expect(toggle().getAttribute("aria-pressed")).toBe("true");

    await act(async () => {
      toggle().click();
    });
    expect(window.localStorage.getItem(SOUND_KEY)).toBe("off");
  });
});

describe("Tempt, tied to the house", () => {
  it("sits on the doorstep and flashes the porch guard when a command would be blocked", async () => {
    await mount();
    const tempt = container.querySelector("section.tempt");
    expect(tempt?.classList.contains("doorstep")).toBe(true);
    expect(container.querySelector(".guard-flash")).toBeNull();

    await act(async () => {
      tempt?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    });
    expect(tempt?.querySelector(".verdict")?.textContent).toContain("Blocked");
    expect(container.querySelector(".guard-flash")).not.toBeNull();
    expect(tempt?.querySelector(".door.blocked")).not.toBeNull();
  });

  it("does not flash for a harmless command", async () => {
    await mount();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[data-preset="benign"]')?.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('section.tempt button[type="submit"]')?.click();
    });
    expect(container.querySelector(".guard-flash")).toBeNull();
  });
});
