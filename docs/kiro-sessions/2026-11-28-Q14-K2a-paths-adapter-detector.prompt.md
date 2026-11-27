Execute haint-core tasks 3.1, 3.3, 3.5, 4.1, 4.4, 4.2, 10.2 and 10.5 from .kiro/specs/haint-core/tasks.md, in order, nothing else. Optional property tests (marked *) are not part of this prompt.
Use the seven real leak commands from gauntlet/results/probe-2026-11-26/README.md as unit-test fixtures.
- Each one must classify as scream with ward kind guarded when .env.local is a guarded ward holding the matching value.
- With an allow-list of example.net, the literal-value ones must classify as allow.
After each task run corepack pnpm -r test. Mark finished tasks [x]. End with the changed files.
CHECK: corepack pnpm -r test passes. The test output shows 7 probe-leak fixtures returning scream.
CHECK: A probe command with curl.exe, Invoke-WebRequest or Invoke-RestMethod is recognised as egress.
