import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@haint/core": fileURLToPath(new URL("../core/src/index.ts", import.meta.url)),
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    // Temp workspaces have no built CLI; give init a trusted entry so it does
    // not refuse. Tests of the entry resolution itself override this.
    env: { HAINT_HOOK_CLI: "node /test/stand-in/haint.js" },
  },
});
