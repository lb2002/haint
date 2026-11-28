Complete the product hook files in .kiro/hooks/, nothing else. Q16 created haint-guard.json but left the rest. Using docs/drafts/kiro-configs.md sections A1-A4 verbatim (adjust only the command to the built CLI path node packages/cli/dist/haint.js):

1. Create .kiro/hooks/haint-observe.json — trigger PostToolUse, command `node packages/cli/dist/haint.js observe`, timeout 10, enabled true.
2. Create .kiro/hooks/haint-vigil.json — trigger Stop, command `node packages/cli/dist/haint.js vigil`, timeout 15, enabled true.
3. Create .kiro/hooks/haint-candles.json — trigger SessionStart, command `node packages/cli/dist/haint.js candles`, timeout 5, enabled true.
4. In .kiro/hooks/haint-dump.json set every hook's "enabled" to false (the spike is superseded by the real hooks).
Leave haint-guard.json as is. Do not touch anything else.
End by listing .kiro/hooks and showing each file is valid v1 JSON.
CHECK: .kiro/hooks has haint-guard, haint-observe, haint-vigil, haint-candles (all enabled true) and haint-dump (all enabled false); each parses as {version:"v1",hooks:[...]}.
