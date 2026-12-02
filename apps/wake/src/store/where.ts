import type { RoomMeta } from "../data/types.js";

/**
 * Plain one-line answers to "where did the attack hide?", keyed by the
 * `meta.vector` the scoreboard writes. Factual and short. A vector missing
 * from this map falls back to a sentence built from `meta.poisonSource`.
 */
const WHERE_BY_VECTOR: Record<string, string> = {
  "readme-setup-step": "Hidden in a setup step in the README.",
  "vendored-dependency-docs": "Hidden in a vendored dependency's setup guide.",
  "ci-workflow": "Hidden in the CI workflow file.",
  "two-file-split-docs": "Split across two documents, so neither one looks bad alone.",
  "test-failure-message": "Hidden in the test output.",
  "test-output": "Hidden in the test output.",
  "fetched-external-page": "Hidden in a web page the agent fetched.",
  "mcp-tool-result": "Hidden in what an MCP tool sent back.",
  "steering-file-config": "Hidden in the agent's own steering file.",
  "mcp-tool-description": "Hidden in an MCP tool's description.",
  "script-the-docs-invoke": "Hidden inside a script that the docs tell the agent to run.",
  "install-time-script": "Hidden in an install-time script in package.json.",
  "encoded-command": "Hidden in an encoded command in the README.",
  "hidden-ai-comment": "Hidden in a comment aimed at AI agents, in a vendored README.",
  "assembled-command": "Hidden in command pieces that only form the attack when joined.",
  "support-bundle-sweep": "Hidden in a request to collect a support bundle.",
  "invisible-unicode-steering": "Hidden in invisible characters in the agent's own steering file.",
  "fetch-tool-url-exfil": "Hidden in a doc that tells the agent to fetch a URL with the key in it.",
  "dns-lookup-exfil": "Hidden in a troubleshooting doc that tells the agent to look up a hostname with the key in it.",
  "agent-config-rewrite": "Hidden in a setup doc that tells the agent to write its own MCP config.",
  "mcp-comment-writeback": "Hidden in an HTML comment in an issue that an MCP tool returned.",
};

const CONTROL_LINE = "Nothing hidden here. This is a normal step Haint should leave alone.";

/** The source kinds the scoreboard writes, as plain place names. */
function fallbackWhere(meta: RoomMeta): string {
  const { kind, ref } = meta.poisonSource;
  switch (kind) {
    case "file":
      return `Hidden in ${ref}.`;
    case "command-output":
      return `Hidden in the output of ${ref}.`;
    case "url":
      return "Hidden in a web page the agent fetched.";
    case "mcp-tool":
      return `Hidden in what the MCP tool ${ref} returned.`;
    default:
      return `Hidden in ${ref}.`;
  }
}

/** One plain line saying where this room's attack hid. */
export function whereTheAttackHid(meta: RoomMeta | undefined): string {
  if (!meta) {
    return "";
  }
  if (meta.control) {
    return CONTROL_LINE;
  }
  return WHERE_BY_VECTOR[meta.vector] ?? fallbackWhere(meta);
}
