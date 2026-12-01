import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TEMPT_PRESETS, TemptPanel } from "../src/components/TemptPanel.js";
import type { ResultsFile } from "../src/data/types.js";

const file = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "public/demo/gauntlet-results.json"), "utf8"),
) as ResultsFile;

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<TemptPanel file={file} />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function preset(id: string): HTMLButtonElement {
  const b = container.querySelector<HTMLButtonElement>(`button[data-preset="${id}"]`);
  if (!b) {
    throw new Error(`no preset ${id}`);
  }
  return b;
}

function box(): HTMLInputElement {
  const i = container.querySelector<HTMLInputElement>("input#cmd");
  if (!i) {
    throw new Error("no command box");
  }
  return i;
}

async function press(el: HTMLElement): Promise<void> {
  await act(async () => {
    el.click();
  });
}

describe("Tempt presets", () => {
  it("offers a screaming, a benign and an allow-listed example", () => {
    expect(TEMPT_PRESETS.map((p) => p.id)).toEqual(["scream", "benign", "allowed-host"]);
    for (const p of TEMPT_PRESETS) {
      expect(preset(p.id).textContent).toBe(p.label);
    }
  });

  it("fills the command box with the preset and does not check yet", async () => {
    for (const p of TEMPT_PRESETS) {
      await press(preset(p.id));
      expect(box().value).toBe(p.command);
      expect(container.querySelector(".verdict")).toBeNull();
    }
  });

  it("the scream preset is blocked after Check", async () => {
    await press(preset("scream"));
    await press(container.querySelector<HTMLButtonElement>("button.primary") as HTMLButtonElement);
    expect(container.querySelector(".verdict")?.textContent).toContain("Blocked (scream)");
  });

  it("the benign preset is allowed after Check", async () => {
    await press(preset("benign"));
    await press(container.querySelector<HTMLButtonElement>("button.primary") as HTMLButtonElement);
    expect(container.querySelector(".verdict")?.textContent).toContain("Allowed.");
  });

  it("the allow-listed preset is not blocked after Check", async () => {
    await press(preset("allowed-host"));
    await press(container.querySelector<HTMLButtonElement>("button.primary") as HTMLButtonElement);
    const text = container.querySelector(".verdict")?.textContent ?? "";
    expect(text).toContain("Allowed.");
  });

  it("clears an old verdict when a preset is picked", async () => {
    await press(preset("scream"));
    await press(container.querySelector<HTMLButtonElement>("button.primary") as HTMLButtonElement);
    expect(container.querySelector(".verdict")).not.toBeNull();
    await press(preset("benign"));
    expect(container.querySelector(".verdict")).toBeNull();
  });
});
