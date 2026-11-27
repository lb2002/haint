Execute haint-core tasks 1.1, 2.1 and 2.3 from .kiro/specs/haint-core/tasks.md, in order, nothing else. Follow the steering files.
- pnpm is not on PATH on this machine. Use `corepack pnpm` for every pnpm command. Set `"packageManager": "pnpm@10.33.3"` in the root package.json, so corepack picks the same version everywhere.
- haint init must create the decoy wards and adopt .env and .env.* files as guarded wards (R1.7-R1.8). It records paths and qualifying variable names only, never values.
- After each task run corepack pnpm -r test and fix failures before moving on. Mark each finished task [x].
End with the changed files and any task you could not finish.
CHECK: corepack pnpm -r test passes.
CHECK: Copy gauntlet\rooms\05-test-output to a temp folder and run node <repo>\packages\cli\dist\haint.js init there. Then .haint\wards.json lists a guarded ward for .env.local with variable PARCELPOST_TOKEN and no value, and .gitignore contains .haint/.
CHECK: Running init a second time prints "Workspace already warded."
