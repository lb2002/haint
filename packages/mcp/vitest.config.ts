import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@haint\/cli\/dist\/(.*)\.js$/,
        replacement: `${fileURLToPath(new URL("../cli/src/", import.meta.url))}$1.ts`,
      },
      {
        find: "@haint/core",
        replacement: fileURLToPath(new URL("../core/src/index.ts", import.meta.url)),
      },
    ],
  },
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    // Temp workspaces have no built CLI; give init a trusted entry.
    env: { HAINT_HOOK_CLI: "node /test/stand-in/haint.js" },
  },
});
