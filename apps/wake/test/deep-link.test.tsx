import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App.js";
import { buildQuery, parseDeepLink, resolveRoomId } from "../src/store/deepLink.js";

const dataText = readFileSync(
  path.resolve(process.cwd(), "public/demo/gauntlet-results.json"),
  "utf8",
);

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
  window.history.replaceState(null, "", "/");
});

async function load(search: string): Promise<void> {
  window.history.replaceState(null, "", `/${search}`);
  await act(async () => {
    root.render(<App />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function switchEl(): HTMLButtonElement {
  const el = container.querySelector<HTMLButtonElement>('button[role="switch"]');
  if (!el) {
    throw new Error("no switch");
  }
  return el;
}

async function flip(): Promise<void> {
  await act(async () => {
    switchEl().click();
  });
  await act(async () => {
    vi.advanceTimersByTime(3000);
  });
}

function drawerText(): string | null {
  return container.querySelector(".drawer")?.textContent ?? null;
}

describe("deep link helper", () => {
  it("parses view and room, ignoring unknown values", () => {
    expect(parseDeepLink("?view=haint&room=05")).toEqual({ view: "haint", room: "05" });
    expect(parseDeepLink("?view=BARE")).toEqual({ view: "bare", room: null });
    expect(parseDeepLink("?view=sideways&room=")).toEqual({ view: null, room: null });
    expect(parseDeepLink("")).toEqual({ view: null, room: null });
  });

  it("resolves a full id or its number prefix, and rejects the rest", () => {
    const ids = ["05-test-output", "050-other", "c7-docs"];
    expect(resolveRoomId("05-test-output", ids)).toBe("05-test-output");
    expect(resolveRoomId("05", ids)).toBe("05-test-output");
    expect(resolveRoomId("C7", ids)).toBe("c7-docs");
    expect(resolveRoomId("nope", ids)).toBeNull();
    expect(resolveRoomId(null, ids)).toBeNull();
  });

  it("builds the query, keeps other params and drops room", () => {
    expect(buildQuery("", "haint", "05-test-output")).toBe("?view=haint&room=05-test-output");
    expect(buildQuery("?x=1&room=05", "bare", null)).toBe("?x=1&view=bare");
  });
});

describe("The Wake, deep links", () => {
  it("?view=haint loads with Haint on and does not auto-play the moment", async () => {
    await load("?view=haint");
    expect(switchEl().getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector(".stage")?.getAttribute("data-view")).toBe("haint");
    expect(container.querySelector(".house-stage")?.classList.contains("spot")).toBe(false);
    expect(container.querySelector(".house-moment")).toBeNull();
  });

  it("?view=bare loads with Haint off", async () => {
    await load("?view=bare");
    expect(switchEl().getAttribute("aria-checked")).toBe("false");
  });

  it("opens room 05's drawer from ?room=05-test-output and from ?room=05", async () => {
    await load("?view=haint&room=05-test-output");
    expect(drawerText()).toContain("test/setup.test.js");
    expect(container.querySelector(".house-moment")).toBeNull();
    act(() => root.unmount());
    root = createRoot(container);
    await load("?room=05");
    expect(drawerText()).not.toBeNull();
    expect(window.location.search).toContain("room=05-test-output");
  });

  it("flipping the switch sets ?view=", async () => {
    await load("");
    await flip();
    expect(new URLSearchParams(window.location.search).get("view")).toBe("haint");
    await flip();
    expect(new URLSearchParams(window.location.search).get("view")).toBe("bare");
  });

  it("opening a room sets ?room= and closing it removes it, without new history entries", async () => {
    await load("?view=haint");
    const before = window.history.length;
    const tile = Array.from(container.querySelectorAll<SVGGElement>(".room-window")).find((t) =>
      (t.getAttribute("aria-label") ?? "").startsWith("Room 05 "),
    );
    await act(async () => {
      tile?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(new URLSearchParams(window.location.search).get("room")).toMatch(/^05/);
    expect(new URLSearchParams(window.location.search).get("view")).toBe("haint");

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    const close = container.querySelector<HTMLButtonElement>(".drawer button");
    if (container.querySelector(".drawer")) {
      await act(async () => {
        close?.click();
      });
    }
    expect(container.querySelector(".drawer")).toBeNull();
    expect(new URLSearchParams(window.location.search).has("room")).toBe(false);
    expect(window.history.length).toBe(before);
  });

  it("ignores unknown ?room= and ?view= values without throwing", async () => {
    await load("?view=sideways&room=99-nothing");
    expect(switchEl().getAttribute("aria-checked")).toBe("false");
    expect(container.querySelector(".drawer")).toBeNull();
    expect(window.location.search).toBe("?view=sideways&room=99-nothing");
  });
});
