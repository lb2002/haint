#!/usr/bin/env node
import { runInit } from "./commands/init.js";

function main(argv: string[]): number {
  const [command, ...rest] = argv;

  switch (command) {
    case "init": {
      const candles = rest.includes("--candles");
      const result = runInit({ workspaceRoot: process.cwd(), candles });
      process.stdout.write(`${result.message}\n`);
      return 0;
    }
    case undefined:
    case "--help":
    case "-h":
      process.stdout.write(
        "Usage: haint <command>\n\n" +
          "Commands:\n" +
          "  init [--candles]   Plant wards and register hooks in the current workspace\n",
      );
      return 0;
    default:
      process.stderr.write(`haint: unknown command "${command}"\n`);
      return 1;
  }
}

process.exit(main(process.argv.slice(2)));
