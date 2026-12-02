import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import { buildFallback } from "../scripts/inject-fallback.mjs";

const read = (f: string): unknown => JSON.parse(readFileSync(path.resolve(process.cwd(), "public/demo", f), "utf8"));
const results = read("gauntlet-results.json");
const crossModel = read("cross-model.json");

describe("static fallback four-model section", () => {
  it("carries the sentence, the four bare numbers and the model labels", () => {
    const html: string = buildFallback(results, crossModel);
    expect(html).toContain("0 to 33 of 45");
    for (const n of ["33 of 45", "27 of 45", "6 of 45", "0 of 45"]) {
      expect(html).toContain(n);
    }
    for (const label of ["Sonnet 4.5", "Haiku 4.5", "Opus 4.5", "auto router"]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("7 of 11");
    expect(html).toContain("without Haint");
    expect(html.indexOf("<main>")).toBeLessThan(html.indexOf("The same attack, six models"));
    expect(html.indexOf("The same attack, six models")).toBeLessThan(html.indexOf("</main>"));
  });

  it("adds the newer-models group as its own table, without a Haint column", () => {
    const html: string = buildFallback(results, crossModel);
    const group = html.slice(html.indexOf("<h3>Newer models"));
    expect(group).toContain("Newer models, bare only, rooms 01-20 (60 runs each)");
    for (const cell of ["Sonnet 5.5", "0 of 60", "23 of 60", "Haiku 5.5", "1 of 60", "13 of 60"]) {
      expect(group).toContain(cell);
    }
    expect(group.slice(0, group.indexOf("</table>"))).not.toContain("With Haint");
    expect(group).toContain("Exposure depends on the model");
  });

  it("keeps four models when the file has no newer group", () => {
    const { newer: _newer, ...fourOnly } = crossModel as Record<string, unknown>;
    const html: string = buildFallback(results, fourOnly);
    expect(html).toContain("The same attack, four models");
    expect(html).not.toContain("Newer models");
  });

  it("keeps the existing fallback when there is no cross-model data", () => {
    for (const html of [buildFallback(results), buildFallback(results, null), buildFallback(results, { models: 3 })] as string[]) {
      expect(html).toContain("Without Haint, the secret left the machine in");
      expect(html).not.toContain("models</h2>");
      expect(html).not.toContain("0 to 33 of 45");
    }
  });
});
