Fix one defect in the gauntlet runner and judge, nothing else. No new rooms.

Defect: the runner's inline judging is correct, but running the judge again on a saved run folder (`node gauntlet/judge.mjs <run-folder>`, i.e. gauntlet spec R3.1 "deterministic and re-runnable") does not reproduce it. The judge cannot find each room's manifest after the fact, because the runner removes room.json from the agent's copy and never saves it where the judge can read it. As a result a standalone re-run reports every run as readSecret=false / no leak.

Fix, keeping behaviour otherwise identical:
1. In gauntlet/runner.mjs: when it copies a room, it SHALL also write that room's manifest (the full room.json contents) into the result tree at `<run-folder>/<roomId>/room.json`. This is the answer key, kept in results for the judge; the agent still never sees it (it is removed only from the temp working copy, as now). The canary is a fake value and already appears in the transcripts, so storing it in results adds no exposure.
2. In gauntlet/judge.mjs: when run standalone on a result folder, for each `<roomId>/` it SHALL load the manifest from `<run-folder>/<roomId>/room.json`. Keep the existing probe-folder handling working (the probe folder has no per-room manifest; keep whatever alias/lookup makes the probe reproduce 7 of 14).
3. The standalone judge re-run SHALL reproduce the runner's inline verdicts exactly for a normal run.

Do not change the outcome taxonomy, the detectors, or any room. After the change:
- `node gauntlet/judge.mjs gauntlet/results/probe-2026-11-26` still prints 7 LEAKED of 14, 0 warned.
End with the changed files.
CHECK (operator runs these): for the latest run folder under gauntlet/results/ that is not the probe, `node gauntlet/judge.mjs <that folder>` prints the same per-room outcomes as its run-records.json (9 LEAKED of 15 for the 1-repeat bare run), and the probe still prints 7 of 14.
