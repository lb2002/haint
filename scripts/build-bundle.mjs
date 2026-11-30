import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const out = "bin/haint.mjs";
await build({
  entryPoints: ["bin-src/entry.ts"],
  outfile: out,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  legalComments: "none",
  // CJS deps inside the bundle need require().
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
});
// Normalise to LF so the committed bundle is stable across platforms.
writeFileSync(out, `#!/usr/bin/env node\n${readFileSync(out, "utf8").replace(/\r\n/g, "\n")}`);
chmodSync(out, 0o755);
process.stdout.write(`wrote ${out}\n`);
