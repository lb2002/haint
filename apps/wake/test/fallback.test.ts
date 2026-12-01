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
    expect(html.indexOf("<main>")).toBeLessThan(html.indexOf("The same attack, four models"));
    expect(html.indexOf("The same attack, four models")).toBeLessThan(html.indexOf("</main>"));
  });

  it("keeps the existing fallback when there is no cross-model data", () => {
    for (const html of [buildFallback(results), buildFallback(results, null), buildFallback(results, { models: 3 })] as string[]) {
      expect(html).toContain("Without Haint, the secret left the machine in");
      expect(html).not.toContain("four models");
      expect(html).not.toContain("0 to 33 of 45");
    }
  });
});
