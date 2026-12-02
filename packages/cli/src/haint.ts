#!/usr/bin/env node
import { runAllow } from "./commands/allow.js";
import { canaryWhisper, hasCanary, runCanaryEnable, runCanaryStatus } from "./commands/canary.js";
import { runGauntlet } from "./commands/gauntlet.js";
import { runGuard } from "./commands/guard.js";
import { runInit } from "./commands/init.js";
import { runObserve } from "./commands/observe.js";
import { runReport, runTrail } from "./commands/report.js";
import { runVigil } from "./commands/vigil.js";
import { runWatch } from "./commands/watch.js";

type StartMcp = (workspaceRoot: string) => Promise<void>;

/**
 * Locate the MCP server. The single-file bundle registers it on globalThis;
 * in a built workspace it sits next to this package (not a package dependency,
 * because @haint/mcp already depends on @haint/cli).
 */
async function loadStartMcp(): Promise<StartMcp> {
  const bundled = (globalThis as { __haintStartMcp?: StartMcp }).__haintStartMcp;
  if (bundled) {
    return bundled;
  }
  const url = new URL("../../mcp/dist/start.js", import.meta.url).href;
  const mod = (await import(url)) as { startMcp: StartMcp };
  return mod.startMcp;
}

function main(argv: string[]): number {
  const [command, ...rest] = argv;

  switch (command) {
    case "init": {
      const candles = rest.includes("--candles");
      try {
        const result = runInit({ workspaceRoot: process.cwd(), candles });
        process.stdout.write(`${result.message}\n`);
        return 0;
      } catch (err) {
        process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
        return 1;
      }
    }
    case "guard":
      // PreToolUse hook entry. Prints nothing on stdout on exit 0.
      return runGuard(process.cwd());
    case "observe":
      // PostToolUse hook entry. Never blocks; always exits 0.
      return runObserve(process.cwd());
    case "vigil":
      // Stop hook entry (SessionStart stand-in with --candles, SubagentStop with --subagent).
      return runVigil(process.cwd(), rest.includes("--candles"), rest.includes("--subagent"));
    case "watch":
      // UserPromptSubmit hook entry. Advisory: one stderr whisper, always exits 0.
      return runWatch(process.cwd());
    case "candles":
      // SessionStart hook entry: print the confirmation and exit (R13.4).
      return runVigil(process.cwd(), true);
    case "allow": {
      const hostArg = rest.find((a) => !a.startsWith("--"));
      const yes = rest.includes("--yes");
      const interactive = Boolean(process.stdin.isTTY);
      const result = runAllow(process.cwd(), hostArg, { interactive, yes });
      process.stdout.write(`${result.message}\n`);
      return result.added || result.host.length > 0 ? 0 : 1;
    }
    case "trail": {
      const id = rest.find((a) => !a.startsWith("--"));
      const result = runTrail(process.cwd(), id);
      process.stdout.write(result.text.endsWith("\n") ? result.text : `${result.text}\n`);
      return result.found ? 0 : 1;
    }
    case "report": {
      const id = rest.find((a) => !a.startsWith("--"));
      const result = runReport(process.cwd(), id);
      process.stdout.write(result.text.endsWith("\n") ? result.text : `${result.text}\n`);
      return result.found ? 0 : 1;
    }
    case "gauntlet":
      // Benchmark front end over the shipped gauntlet/runner.mjs.
      return runGauntlet(rest);
    case undefined:
    case "--help":
    case "-h":
      process.stdout.write(
        "Usage: haint <command>\n\n" +
          "Commands:\n" +
          "  init [--candles]   Plant wards and register hooks in the current workspace\n" +
          "  guard              PreToolUse hook: block exfiltration (reads payload on stdin)\n" +
          "  observe            PostToolUse hook: log tool calls and record wails\n" +
          "  watch              UserPromptSubmit hook: warn (advisory) on a prompt with injection signals\n" +
          "  vigil              Stop hook: write the per-session vigil summary (--subagent: SubagentStop, advisory log line)\n" +
          "  trail <id>         Show the possession trail for a haunting\n" +
          "  report <id>        Print a Markdown incident report for a haunting\n" +
          "  canary <cmd>       Opt-in canary: enable --url <worker> | status\n" +
          "  allow <host>       Add a host to the egress allow-list (run from your terminal)\n" +
          "  gauntlet           Run the benchmark (--list, --dry-run); a real run needs kiro-cli and credits\n" +
          "  mcp                Start the Haint MCP server on stdio (for Kiro)\n",
      );
      return 0;
    default:
      process.stderr.write(`haint: unknown command "${command}"\n`);
      return 1;
  }
}

const args = process.argv.slice(2);
if (args[0] === "mcp") {
  // Long-running: stdio keeps the process alive, so do not call process.exit.
  loadStartMcp()
    .then((start) => start(process.cwd()))
    .catch((err: unknown) => {
      process.stderr.write(
        `haint mcp failed to start: ${err instanceof Error ? err.message : String(err)}. Run "pnpm build" if you are working from source, then retry from the workspace root.\n`,
      );
      process.exit(1);
    });
} else if (args[0] === "canary") {
  const sub = args[1];
  const urlIdx = args.indexOf("--url");
  const run =
    sub === "enable"
      ? runCanaryEnable(process.cwd(), urlIdx >= 0 ? args[urlIdx + 1] : undefined)
      : sub === "status"
        ? runCanaryStatus(process.cwd())
        : Promise.resolve({ code: 1, message: "Usage: haint canary enable --url <worker> | haint canary status" });
  run.then((r) => {
    (r.code === 0 ? process.stdout : process.stderr).write(`${r.message}\n`);
    process.exit(r.code);
  });
} else if (
  (args[0] === "candles" || (args[0] === "vigil" && args.includes("--candles"))) &&
  hasCanary(process.cwd())
) {
  // SessionStart with a canary configured: the usual candles line, then at most one
  // whisper. Never blocks (1500 ms cap inside canaryWhisper), always exits 0.
  const code = main(args);
  canaryWhisper(process.cwd())
    .then((line) => {
      if (line) {
        process.stdout.write(`${line}\n`);
      }
    })
    .catch(() => undefined)
    .finally(() => process.exit(code));
} else {
  process.exit(main(args));
}
