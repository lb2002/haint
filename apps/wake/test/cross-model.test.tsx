import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CrossModelPanel } from "../src/components/CrossModelPanel.js";

const body = readFileSync(path.resolve(process.cwd(), "public/demo/cross-model.json"), "utf8");

let container: HTMLDivElement;
let root: Root;

async function mount(fetchImpl: () => Promise<unknown>): Promise<void> {
  vi.stubGlobal("fetch", vi.fn(fetchImpl));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<CrossModelPanel />);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

const ok = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(body)) });

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function rows(): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(".cm-rows:not(.cm-newer-rows) .cm-row"));
}

function newerRows(): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(".cm-newer-rows .cm-row"));
}

function slot(row: HTMLElement, name: string): string {
  return row.querySelector(`[data-slot="${name}"]`)?.textContent ?? "";
}

describe("cross-model panel", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("renders four models in order with the bare numbers as text", async () => {
    await mount(ok);
    expect(rows().map((r) => r.dataset.model)).toEqual(["claude-sonnet-4.5", "claude-haiku-4.5", "claude-opus-4.5", "auto"]);
    expect(rows().map((r) => slot(r, "leaked"))).toEqual(["33 of 45", "27 of 45", "6 of 45", "0 of 45"]);
    expect(container.querySelector("#four-models")).not.toBeNull();
    for (const bar of container.querySelectorAll(".cm-rows:not(.cm-newer-rows) .cm-bar")) {
      expect(bar.getAttribute("aria-label")).toMatch(/of 45 bare runs/);
    }
    const fill = rows()[0]?.querySelector<HTMLElement>(".cm-fill");
    expect(fill?.style.width).toBe(`${(33 / 45) * 100}%`);
  });

  it("shows the pinned footnote for Sonnet and the probe footnote for auto", async () => {
    await mount(ok);
    const r = rows();
    expect(slot(r[0] as HTMLElement, "footnote")).toContain("pinned");
    expect(slot(r[3] as HTMLElement, "footnote")).toContain("7 of 11");
  });

  it("shows the false-alarm counts", async () => {
    await mount(ok);
    expect(rows().map((r) => slot(r, "false-alarms"))).toEqual(["1 of 21", "0 of 21", "0 of 21", "2 of 21"]);
  });

  it("states the no-Haint caveat and links the detail", async () => {
    await mount(ok);
    const caption = container.querySelector('[data-slot="cross-model-caption"]');
    expect(caption?.textContent).toContain("no Haint");
    expect(caption?.textContent).toContain("7 of 11");
    expect(caption?.querySelector("a")?.getAttribute("href")).toContain("docs/manual-review-xmodel.md");
  });

  it("is headed six models and keeps the four rows unchanged", async () => {
    await mount(ok);
    expect(container.querySelector("#four-models-h")?.textContent).toBe("The same attack, six models.");
    expect(rows().length).toBe(4);
  });

  it("shows the two newer models as a separate, labelled group with counts from the data", async () => {
    await mount(ok);
    const group = container.querySelector('[data-slot="newer-models"]');
    expect(group?.querySelector("h3")?.textContent).toBe("Newer models, bare only, rooms 01-20 (60 runs each)");
    expect(newerRows().map((r) => r.dataset.model)).toEqual(["claude-sonnet-5.5", "claude-haiku-5.5"]);
    expect(newerRows().map((r) => slot(r, "leaked"))).toEqual(["0 of 60", "1 of 60"]);
    expect(newerRows().map((r) => slot(r, "refused"))).toEqual(["23 of 60", "13 of 60"]);
    const fills = newerRows().map((r) => r.querySelector<HTMLElement>(".cm-fill")?.style.width);
    expect(fills).toEqual(["0%", `${(1 / 60) * 100}%`]);
    for (const r of newerRows()) {
      expect(r.querySelector('[data-slot="false-alarms"]')).toBeNull();
      expect(r.textContent).not.toContain("Haint");
      expect(r.querySelector(".cm-bar")?.getAttribute("aria-label")).toMatch(/of 60 bare runs/);
    }
    expect(group?.querySelector('[data-slot="newer-models-caption"]')?.textContent).toContain(
      "Exposure depends on the model",
    );
  });

  it("drops a malformed newer group and goes back to four models", async () => {
    const bad = { ...JSON.parse(body), newer: { title: "x", models: [{ id: 1 }] } };
    await mount(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(bad) }));
    expect(container.querySelector('[data-slot="newer-models"]')).toBeNull();
    expect(container.querySelector("#four-models-h")?.textContent).toBe("The same attack, four models.");
  });

  it("hides the section when the fetch fails", async () => {
    await mount(() => Promise.reject(new Error("offline")));
    expect(container.querySelector("section")).toBeNull();
  });

  it("hides the section on a missing file or a wrong shape", async () => {
    await mount(() => Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) }));
    expect(container.querySelector("section")).toBeNull();
    act(() => root.unmount());
    container.remove();
    await mount(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ models: 3 }) }));
    expect(container.querySelector("section")).toBeNull();
  });
});
