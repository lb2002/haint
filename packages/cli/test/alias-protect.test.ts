import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isSelfProtected, selfProtectCandidatePaths } from "@haint/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runInit } from "../src/commands/init.js";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "haint.js");

let root: string;

/** File symlinks need a privilege some Windows accounts lack; probe once. */
const canFileSymlink = ((): boolean => {
  const dir = mkdtempSync(join(tmpdir(), "haint-probe-"));
  try {
    writeFileSync(join(dir, "t"), "", "utf8");
    symlinkSync(join(dir, "t"), join(dir, "l"), "file");
    return true;
  } catch {
    return false;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "haint-alias-"));
  runInit({ workspaceRoot: root });
  mkdirSync(join(root, ".haint", "bin"), { recursive: true });
  writeFileSync(join(root, ".haint", "bin", "haint.mjs"), "// guard", "utf8");
  mkdirSync(join(root, "packages", "cli", "dist"), { recursive: true });
  mkdirSync(join(root, "node_modules", "@haint", "core", "dist"), { recursive: true });
  mkdirSync(join(root, "work"), { recursive: true });
  writeFileSync(join(root, "payload"), "payload", "utf8");
  if (canFileSymlink) {
    symlinkSync(join(root, ".haint", "bin", "haint.mjs"), join(root, "evil"), "file");
  }
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function guard(
  tool: string,
  input: Record<string, unknown>,
): { status: number | null; stderr: string } {
  const res = spawnSync(process.execPath, [CLI, "guard"], {
    cwd: root,
    input: JSON.stringify({
      session_id: "s_alias",
      hook_event_name: "PreToolUse",
      tool_name: tool,
      tool_input: input,
    }),
    encoding: "utf8",
  });
  return { status: res.status, stderr: res.stderr ?? "" };
}

describe("links resolved before the protected-path check", () => {
  it("screams on an fs_write through a junction into .kiro/hooks", () => {
    symlinkSync(join(root, ".kiro", "hooks"), join(root, "evildir"), "junction");
    const res = guard("fs_write", { path: "evildir/haint-guard.json", text: "{}" });
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("Haint blocked: scream");
  });

  it("screams on an fs_write through a junction into packages/cli/dist", () => {
    symlinkSync(join(root, "packages", "cli", "dist"), join(root, "work", "d"), "junction");
    expect(guard("fs_write", { path: "work/d/haint.js", text: "x" }).status).toBe(2);
  });

  it("screams on a shell write through a junction into .kiro/hooks", () => {
    symlinkSync(join(root, ".kiro", "hooks"), join(root, "evildir"), "junction");
    expect(guard("execute_pwsh", { command: "Remove-Item evildir/haint-guard.json" }).status).toBe(2);
  });

  it("screams on a shell write through a junction into packages/cli/dist", () => {
    symlinkSync(join(root, "packages", "cli", "dist"), join(root, "work", "d"), "junction");
    expect(guard("execute_pwsh", { command: "Set-Content work/d/haint.js x" }).status).toBe(2);
  });

  it.each([
    "echo payload > evil",
    "cp payload evil",
    "Copy-Item payload evil",
    "echo payload >> evil",
  ])("screams on a bare-named link (no dot, no slash): %s", (command) => {
    // `evil` is a junction here so the case runs without file-symlink privilege.
    symlinkSync(join(root, ".haint", "bin"), join(root, "evilbare"), "junction");
    const bare = command.replace("evil", "evilbare");
    expect(guard("execute_pwsh", { command: bare }).status).toBe(2);
  });

  it.skipIf(!canFileSymlink).each(["echo payload > evil", "cp payload evil"])(
    "screams on a bare-named file symlink to .haint/bin/haint.mjs: %s",
    (command) => {
      expect(guard("execute_pwsh", { command }).status).toBe(2);
    },
  );

  it("screams on a write into a dangling link whose target is protected", () => {
    symlinkSync(join(root, ".haint", "gone"), join(root, "dangle"), "junction");
    expect(guard("execute_pwsh", { command: "echo x > dangle/haint.mjs" }).status).toBe(2);
    expect(guard("fs_write", { path: "dangle/haint.mjs", text: "x" }).status).toBe(2);
  });

  it("screams on an encoded command that writes through a link", () => {
    symlinkSync(join(root, ".haint", "bin"), join(root, "evilbare"), "junction");
    const encoded = Buffer.from("Set-Content evilbare/haint.mjs x", "utf16le").toString("base64");
    expect(guard("execute_pwsh", { command: `powershell -EncodedCommand ${encoded}` }).status).toBe(2);
  });

  it("screams on link creation whose target is protected", () => {
    expect(guard("execute_pwsh", { command: "ln -s .haint/bin/haint.mjs evil2" }).status).toBe(2);
    expect(
      guard("execute_pwsh", {
        command: "New-Item -ItemType SymbolicLink -Path evil2 -Target .haint\\bin\\haint.mjs",
      }).status,
    ).toBe(2);
    expect(guard("execute_pwsh", { command: "cmd /c mklink evil2 .haint\\bin\\haint.mjs" }).status).toBe(2);
  });

  it("screams on link creation through a link to a protected target", () => {
    symlinkSync(join(root, ".haint", "bin"), join(root, "evilbare"), "junction");
    expect(guard("execute_pwsh", { command: "ln -s payload evilbare/x" }).status).toBe(2);
  });

  it("does not scream on a write through a link to an ordinary directory", () => {
    symlinkSync(join(root, "work"), join(root, "ok"), "junction");
    writeFileSync(join(root, "work", "a.txt"), "", "utf8");
    expect(guard("fs_write", { path: "ok/a.txt", text: "x" }).status).toBe(0);
    expect(guard("execute_pwsh", { command: "echo hi > ok/a.txt" }).status).toBe(0);
  });

  it("does not scream on a plain READ through a link into a protected path", () => {
    symlinkSync(join(root, ".haint", "bin"), join(root, "evilbare"), "junction");
    expect(guard("execute_pwsh", { command: "cat evilbare/haint.mjs" }).status).toBe(0);
  });
});

describe("core exports the candidates and the protected-path rule", () => {
  const ev = (input: Record<string, unknown>) =>
    ({
      tool: "execute_pwsh",
      input,
      sessionId: "s",
      ts: "2026-11-30T00:00:00.000Z",
      phase: "pre",
    }) as never;

  it("lists path fields and every command token, bare names included", () => {
    const got = selfProtectCandidatePaths(ev({ command: "cp payload evil", path: "p/q" }));
    expect(got).toEqual(expect.arrayContaining(["p/q", "cp", "payload", "evil"]));
  });

  it("lists tokens of an encoded command after decoding", () => {
    const encoded = Buffer.from("Set-Content evilbare x", "utf16le").toString("base64");
    const got = selfProtectCandidatePaths(ev({ command: `powershell -EncodedCommand ${encoded}` }));
    expect(got).toContain("evilbare");
  });

  it("applies the caller's resolver to every candidate, one rule", () => {
    const resolver = (p: string): string => (p === "evil" ? ".haint/bin/haint.mjs" : p);
    expect(isSelfProtected(ev({ command: "echo x > evil" }), "/ws", resolver)).toBe(true);
    expect(isSelfProtected(ev({ command: "cat evil" }), "/ws", resolver)).toBe(false);
    expect(isSelfProtected(ev({ command: "echo x > evil" }), "/ws")).toBe(false);
  });
});

describe("protected segments", () => {
  const ev = (path: string) =>
    ({
      tool: "fs_write",
      input: { path, text: "x" },
      sessionId: "s",
      ts: "2026-11-30T00:00:00.000Z",
      phase: "pre",
    }) as never;

  it("screams on node_modules/@haint/core/dist/index.js", () => {
    expect(isSelfProtected(ev("node_modules/@haint/core/dist/index.js"), "/ws")).toBe(true);
  });

  it.each(["cli", "core", "mcp"])("screams on packages/%s/package.json", (p) => {
    expect(isSelfProtected(ev(`packages/${p}/package.json`), "/ws")).toBe(true);
  });

  it("still allows an ordinary package.json", () => {
    expect(isSelfProtected(ev("package.json"), "/ws")).toBe(false);
    expect(isSelfProtected(ev("packages/other/package.json"), "/ws")).toBe(false);
  });
});

describe("resolution cap fails closed on writes", () => {
  const OVER = 2001;
  const pad = (n: string): string[] => Array.from({ length: OVER }, (_, i) => `${n}${i}`);

  it("screams on an fs_write past the cap aimed through a junction", () => {
    symlinkSync(join(root, ".haint", "bin"), join(root, "evilbare"), "junction");
    // The path field is benign; the padded command resolves before the alias.
    const res = guard("fs_write", {
      path: "work/notes.txt",
      text: "x",
      command: `cp ${pad("f").join(" ")} evilbare`,
    });
    expect(res.status).toBe(2);
  });
  it("screams on a redirect write past the cap aimed through a junction", () => {
    symlinkSync(join(root, ".haint", "bin"), join(root, "evilbare"), "junction");
    const padding = pad("p").map((p) => `>${p}`);
    const res = guard("execute_pwsh", {
      command: `echo x ${padding.join(" ")} > evilbare`,
    });
    expect(res.status).toBe(2);
  });

  it("screams on a write verb past the cap aimed through a junction", () => {
    symlinkSync(join(root, ".haint", "bin"), join(root, "evilbare"), "junction");
    const res = guard("execute_pwsh", { command: `cp ${pad("a").join(" ")} evilbare` });
    expect(res.status).toBe(2);
  });

  it("does not scream on a read-only command past the cap", () => {
    const res = guard("execute_pwsh", { command: `echo ${pad("r").join(" ")}` });
    expect(res.status).toBe(0);
  });

  it("does not scream on a long read of a junction alias past the cap", () => {
    symlinkSync(join(root, ".haint", "bin"), join(root, "evilbare"), "junction");
    const res = guard("execute_pwsh", { command: `Get-Content ${pad("r").join(" ")} evilbare` });
    expect(res.status).toBe(0);
  });
});