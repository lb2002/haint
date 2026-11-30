// Fails the build when the shipped JavaScript or CSS grows past its budget.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const assets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist/assets");
const BUDGET = { ".js": 160 * 1024, ".css": 30 * 1024 }; // gzipped bytes

let failed = false;
for (const [ext, limit] of Object.entries(BUDGET)) {
  let total = 0;
  for (const name of readdirSync(assets).filter((n) => n.endsWith(ext))) {
    total += gzipSync(readFileSync(path.join(assets, name))).length;
  }
  const ok = total <= limit;
  console.log(
    `budget ${ext}: ${(total / 1024).toFixed(1)} KiB gzip of ${limit / 1024} KiB ${ok ? "ok" : "OVER"}`,
  );
  failed ||= !ok;
}
if (failed) {
  process.exit(1);
}
