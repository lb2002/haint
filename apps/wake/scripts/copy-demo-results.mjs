// Copies the newest gauntlet results.json that has both arms into
// public/demo/gauntlet-results.json. Runs before every build.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const resultsDir = path.resolve(here, "../../../gauntlet/results");
const target = path.resolve(here, "../public/demo/gauntlet-results.json");

function hasBothArms(file) {
  try {
    const json = JSON.parse(readFileSync(file, "utf8"));
    const arms = new Set((json.rooms ?? []).map((r) => r.arm));
    return arms.has("bare") && arms.has("haint");
  } catch {
    return false;
  }
}

// Run ids start with an ISO timestamp, so a name sort is a time sort.
const runs = existsSync(resultsDir)
  ? readdirSync(resultsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
      .reverse()
  : [];

const newest = runs
  .map((name) => path.join(resultsDir, name, "results.json"))
  .find((file) => existsSync(file) && hasBothArms(file));

if (newest) {
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(newest, target);
  console.log(`demo results: copied ${path.relative(process.cwd(), newest)}`);
} else if (existsSync(target)) {
  console.warn("demo results: no gauntlet run with both arms found, keeping the bundled copy.");
} else {
  console.error(
    "demo results: no gauntlet run with both arms found and no bundled copy. Run the gauntlet, then build again.",
  );
  process.exit(1);
}
