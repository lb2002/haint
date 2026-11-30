# Q32 — harden the Haint MCP server (redaction fail-closed, self-protection, untrusted output)

The MCP server (Q21) is sound in the happy path, but an automated security review found real gaps that matter for a secret-protection tool. Fix these in `packages/mcp`, `packages/core/src/detect/index.ts`, and `packages/cli/src/kiro-config.ts`. Keep each change minimal and add a test per fix. Don't touch the gauntlet, the rooms, results/, or the Wake.

## 1. Redaction must fail CLOSED (highest priority)
In `packages/mcp/src/tools/respond.ts` (and any masking path), today if the ward registry can't be loaded the code returns the text **unmasked**:
```
} catch { reg = undefined; }
if (!reg) { return text; }
```
That can leak a real secret when `wards.json` exists but fails to parse. **Fail closed:** if a registry file exists but cannot be loaded, return a fixed generic error string (e.g. `"[haint: cannot verify redaction; output withheld]"`), never the raw text. Wrap every tool handler in a try/catch that returns a generic error rather than propagating raw content. (If no registry exists at all — not initialised — it's fine to return text, since there are no wards to leak; distinguish "no registry" from "registry present but unreadable".)

## 2. Mask recursively and in escaped forms
Still in the masking path: it runs `maskSecrets` on `JSON.stringify(payload)`, so a secret in a nested string leaf, or one that JSON-escaping or Markdown-escaping has altered, can slip through. Mask **string leaves recursively before** `JSON.stringify`, and add the JSON-escaped (one and two levels) and Markdown-escaped forms of each guarded value to the set of variants you mask. Mask **before** any Markdown-cell escaping and truncation, so truncation can't cut a value out of the masked set and leave a fragment.

## 3. Treat trail content surfaced to the agent as untrusted
`haint_hauntings` (`tools/hauntings.ts`) and `haint_report` (`tools/report.ts`) return `inputMasked`, excerpts and `ref`/`target`/`tool` that contain attacker-controlled poison text. An agent consuming that output can be prompt-injected by it. Apply the existing `sanitiseSource` allowlist + length cap to `target` and `tool`; and either omit `inputMasked`/excerpts or return them clearly delimited as untrusted data (e.g. wrapped in a labelled fenced block the agent is told not to act on). Remove `haint_hauntings` from `autoApprove` in the mcp.json that `kiro-config.ts` writes until its output is sanitised (keep `haint_check` auto-approved — it returns a verdict, not attacker text).

## 4. Resolve the `haint` server exemption unambiguously
In `detect/index.ts`, the egress exemption for the haint MCP server (task 7.4) keys off a name that can be split ambiguously (`haint_haint`, bare `mcp_haint`). Resolve the server against the configured `mcpServers` keys and grant the exemption only on an exact, unambiguous match; return a non-`haint` sentinel for every other case, so a differently-named server can't inherit the exemption. Keep the existing "haint tool is not egress / other MCP is egress" test passing and add a case for an ambiguous/colliding name being treated as egress.

## 5. Self-protect the MCP trust anchor
In `packages/cli/src/kiro-config.ts` / the `isSelfProtected` list in `detect/index.ts`: add `.kiro/settings/mcp.json` and the resolved MCP server entry point (`packages/mcp/dist/index.js`) to the self-protected paths, so the agent can't rewrite the registration to point `haint` at another command and inherit the auto-approve + egress exemption. A test: a write/edit to `.kiro/settings/mcp.json` is self-protected (screams).

## CHECK (run; log credits + result in `../kiroween/prompt-queue/PROMPT-QUEUE.md`)
1. `corepack pnpm -r test` passes, including the new tests (fail-closed redaction, recursive/escaped masking, sanitised hauntings output, ambiguous-server egress, mcp.json self-protection).
2. `corepack pnpm -r build` clean.
3. State in one line: with a present-but-corrupt `wards.json`, does the respond/mask path return the generic error (not raw text)? (Expected: yes.)

---
*Orchestration note: drafted by Claude Code from an automated security review. Kiro owns the code and tests.*
