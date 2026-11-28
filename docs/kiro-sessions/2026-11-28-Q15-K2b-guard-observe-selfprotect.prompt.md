Execute haint-core tasks 9.1, 9.2, 9.4, 10.1, 10.3, 10.6, 10.7, 5.1, 5.2 and 11.2 from .kiro/specs/haint-core/tasks.md, in order, nothing else.
- The guard prints nothing on stdout when it exits 0, because Kiro adds a hook's stdout to the agent's context on exit 0.
- On a scream it exits 2 with the fixed R12 template on stderr and nothing else.
After each task run corepack pnpm -r test. Mark finished tasks [x]. End with the changed files.
CHECK: Pipe packages/core/test/fixtures/kiro/pre-execute_pwsh.json, edited to curl a guarded value to example.net, into node packages/cli/dist/haint.js guard. Exit code 2, and stderr matches the R12 template with no secret.
CHECK: Pipe 'not json' into the guard. Exit code 0, and a guard_error or adapter_error event is logged.
CHECK: A payload running 'haint allow example.net' exits 2.
