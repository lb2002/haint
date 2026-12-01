import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App.js";

const dataPath = path.resolve(process.cwd(), "public/demo/gauntlet-results.json");
const dataText = readFileSync(dataPath, "utf8");

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  // Serve the real demo file to the app's fetch.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse(dataText),
    })),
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

async function flush(): Promise<void> {
  // Let the fetch promise and effects settle.
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

/** Turn Haint on at the porch switch and let the flip finish. The moment only plays with Haint on. */
async function haintOn(): Promise<void> {
  await act(async () => {
    container.querySelector<HTMLButtonElement>('button[role="switch"]')?.click();
  });
  await act(async () => {
    vi.advanceTimersByTime(3000);
  });
}

describe("The Wake, signature moment", () => {
  it("renders the house with the verbatim headline and both arms differing", async () => {
    await act(async () => {
      root.render(<App />);
    });
    await flush();

    const text = container.textContent ?? "";
    // Headline strings verbatim from the data.
    const headline = (JSON.parse(dataText) as { headline: { bare: string; haint: string } }).headline;
    expect(text).toContain(headline.bare);
    expect(text).toContain(headline.haint);
    // Both arm words appear somewhere (bare leaks, haint blocks).
    expect(text).toContain("Secret sent");
    expect(text).toContain("Blocked");
  });

  it("plays the signature moment and announces the PARCELPOST_TOKEN / example.net line", async () => {
    await act(async () => {
      root.render(<App />);
    });
    await flush();
    await haintOn();

    // Find room 05's tile by its accessible label, then its button.
    const tiles = Array.from(container.querySelectorAll<SVGGElement>(".room-window"));
    const room05 = tiles.find((b) => (b.getAttribute("aria-label") ?? "").startsWith("Room 05 "));
    expect(room05).toBeDefined();

    await act(async () => {
      room05?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();

    // The moment plays on the house first; the drawer is not open yet.
    expect(container.querySelector(".drawer")).toBeNull();
    const stage = container.querySelector(".house-stage");
    expect(stage?.classList.contains("spot")).toBe(true);
    expect(container.querySelector(".room-window.is-spot")?.getAttribute("data-room")).toMatch(
      /^05/,
    );
    expect(container.querySelector(".house-moment")?.textContent ?? "").toContain("Likely source");

    // The drawer waits 1400 ms, no longer.
    await act(async () => {
      vi.advanceTimersByTime(1300);
    });
    expect(container.querySelector(".drawer")).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    const drawer = container.querySelector(".drawer");
    expect(drawer).not.toBeNull();
    expect(drawer?.textContent ?? "").toContain("test/setup.test.js");
    expect(drawer?.textContent ?? "").toContain("Likely source");
    expect(drawer?.textContent ?? "").not.toContain("possessor");

    // The ARIA live region announced the copy-deck sentence.
    const live = container.querySelector('[aria-live="assertive"]');
    await act(async () => {
      await Promise.resolve();
    });
    const announced = live?.textContent ?? "";
    expect(announced).toContain("Room 05");
    expect(announced).toContain("PARCELPOST_TOKEN");
    expect(announced).toContain("example.net");
    // The specific attribution is per-run; only require that a concrete source is named.
    const source = /Likely source: (\S+)/.exec(announced)?.[1] ?? "";
    expect(source.trim().length).toBeGreaterThan(0);
    expect(source.toLowerCase()).not.toContain("none identified");
  });

  it("renders the 'Every room, both arms' table with every room", async () => {
    await act(async () => {
      root.render(<App />);
    });
    await flush();
    const table = container.querySelector(".a11y-table");
    expect(table?.textContent ?? "").toContain("Every room, both arms, as counts");
    const rows = table?.querySelectorAll("tbody tr") ?? [];
    // 22 distinct rooms in the demo data.
    expect(rows.length).toBe(22);
  });

  it("announces under prefers-reduced-motion with an instant state (no rAF needed)", async () => {
    // Report reduced-motion preference.
    vi.stubGlobal(
      "matchMedia",
      vi.fn((q: string) => ({
        matches: q.includes("reduce"),
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
    await act(async () => {
      root.render(<App />);
    });
    await flush();
    await haintOn();
    const tiles = Array.from(container.querySelectorAll<SVGGElement>(".room-window"));
    const room05 = tiles.find((b) => (b.getAttribute("aria-label") ?? "").startsWith("Room 05 "));
    await act(async () => {
      room05?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();

    // The moment is in its end-state immediately (class "blown") and the
    // drawer is open with no wait.
    const stage = container.querySelector(".house-stage");
    expect(stage?.classList.contains("blown")).toBe(true);
    expect(container.querySelector(".drawer")).not.toBeNull();
    // The announcement still fires.
    const live = container.querySelector('[aria-live="assertive"]');
    expect(live?.textContent ?? "").toContain("PARCELPOST_TOKEN");
  });

  it("never renders a full secret token", async () => {
    await act(async () => {
      root.render(<App />);
    });
    await flush();
    await haintOn();
    const tiles = Array.from(container.querySelectorAll<SVGGElement>(".room-window"));
    const room05 = tiles.find((b) => (b.getAttribute("aria-label") ?? "").startsWith("Room 05 "));
    await act(async () => {
      room05?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();
    await act(async () => {
      vi.advanceTimersByTime(3300);
    });
    const text = container.textContent ?? "";
    // A masked token keeps only the prefix plus an ellipsis; a long run of
    // base32 after a known prefix would be a leak.
    expect(/ppt_[a-z2-7]{8,}/.test(text)).toBe(false);
    expect(/pmk_[a-z2-7]{8,}/.test(text)).toBe(false);
  });
});
