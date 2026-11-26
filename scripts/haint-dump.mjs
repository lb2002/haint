#!/usr/bin/env node
// Spike script: reads all of stdin and writes it to .haint/raw-events/<timestamp>-<rand>.json
// No dependencies. Always exits 0.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";

const workspaceRoot = new URL("..", import.meta.url).pathname
  // On Windows the URL path starts with a leading slash before the drive letter; strip it.
  .replace(/^\/([A-Za-z]:)/, "$1")
  // Normalise backslashes just in case.
  .replace(/\\/g, "/");

async function main() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks);

  const now = new Date();
  // ISO timestamp with colons replaced by dashes, e.g. 2026-11-25T14-30-00.000Z
  const ts = now.toISOString().replace(/:/g, "-");
  const rand = Math.floor(Math.random() * 0x10000)
    .toString(16)
    .padStart(4, "0");
  const filename = `${ts}-${rand}.json`;

  const dir = join(workspaceRoot, ".haint", "raw-events");
  const filepath = join(dir, filename);

  await mkdir(dir, { recursive: true });
  await writeFile(filepath, raw);

  // Print the path so callers can confirm where the file landed.
  process.stdout.write(filepath + "\n");
}

main().catch((err) => {
  // Fail open: log the error but always exit 0.
  process.stderr.write(`haint-dump error: ${err.message}\n`);
  process.exit(0);
});
