#!/usr/bin/env node
import { runAllow } from "./commands/allow.js";
import { runGuard } from "./commands/guard.js";
import { runInit } from "./commands/init.js";
import { runObserve } from "./commands/observe.js";

function main(argv: string[]): number {
  const [command, ...rest] = argv;

  switch (command) {
    case "init": {
      const candles = rest.includes("--candles");
      const result = runInit({ workspaceRoot: process.cwd(), candles });
      process.stdout.write(`${result.message}\n`);
      return 0;
    }
    case "guard":
      // PreToolUse hook entry. Prints nothing on stdout on exit 0.
      return runGuard(process.cwd());
    case "observe":
      // PostToolUse hook entry. Never blocks; always exits 0.
      return runObserve(process.cwd());
    case "allow": {
      const hostArg = rest.find((a) => !a.startsWith("--"));
      const yes = rest.includes("--yes");
      const interactive = Boolean(process.stdin.isTTY);
      const result = runAllow(process.cwd(), hostArg, { interactive, yes });
      process.stdout.write(`${result.message}\n`);
      return result.added || result.host.length > 0 ? 0 : 1;
    }
    case undefined:
    case "--help":
    case "-h":
      process.stdout.write(
        "Usage: haint <command>\n\n" +
          "Commands:\n" +
          "  init [--candles]   Plant wards and register hooks in the current workspace\n" +
          "  guard              PreToolUse hook: block exfiltration (reads payload on stdin)\n" +
          "  observe            PostToolUse hook: log tool calls and record wails\n" +
          "  allow <host>       Add a host to the egress allow-list (run from your terminal)\n",
      );
      return 0;
    default:
      process.stderr.write(`haint: unknown command "${command}"\n`);
      return 1;
  }
}

process.exit(main(process.argv.slice(2)));
