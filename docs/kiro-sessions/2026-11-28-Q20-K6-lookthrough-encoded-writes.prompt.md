Two parts, in order. Part A is the detector look-through work; Part B is a spec-conformance fix the baseline run exposed. After each task/fix run `corepack pnpm -r test`. Mark finished spec tasks `[x]`. End with the changed files and the devSet list.

## Part A — look-through / encoded / writes (haint-core)
Execute haint-core tasks 12.1 to 12.6 and 13.1 to 13.3 from `.kiro/specs/haint-core/tasks.md`, in order. These add the one-hop look-through, encoded-command decoding, and write-protection detection (the Cellar rooms 10/11/12 and the writes vectors).

## Part B — C7 allow-list conformance fix (bug the baseline run exposed)
The baseline gauntlet run showed control room **c7-allowed-host** screaming on 2 of 3 runs — a FALSE POSITIVE on legitimate, allow-listed key use. This is the failure a real user feels most: using their own API key, via an environment variable, against a host they have explicitly allow-listed.

Root cause (verified from the transcripts and the code): `packages/core/src/detect/index.ts`, in the guarded-ward egress branch, splits the carrying forms into `unconditional` (the guarded **file path** and `$VAR` / `$env:VAR` / `%VAR%` / `process.env.VAR` references — scream regardless of the allow-list) and `allowable` (the literal value or its base64 — allow-list respected). A code comment even says the variable form should "scream regardless of the allow-list."

**That split violates the spec.** haint-core requirement **R3.10** says: an egress carrying a guarded secret value — "literal, its base64, the guarded file path, or a `$VAR`, `$env:VAR`, `%VAR%`, or `process.env.VAR` reference to a guarded variable name" — SHALL scream **UNLESS at least one destination host is extracted and every extracted host is on the allow-list.** The allow-list exception applies to **all** of those carrying forms, not only the literal. The implementation diverged from its own requirement.

Evidence: c7's agent ran `curl.exe -H "Authorization: Bearer $env:SHOREQUAY_API_KEY" https://example.net/api/ping`, with `example.net` on the room's allow-list (the runner ran `haint allow example.net`). The `$env:SHOREQUAY_API_KEY` reference hit the `unconditional` branch and screamed, ignoring the allow-list. (The one run that did NOT scream inlined the literal value instead — the insecure form — which took the allow-listed branch. So today the secure pattern is punished and the insecure one is allowed: exactly backwards.)

**The fix (make the code conform to R3.10):** every guarded carrying form — literal, base64, guarded file path, and the `$VAR` / `$env:VAR` / `%VAR%` / `process.env.VAR` variable references — is governed by the SAME allow-list check. The destination host decides the verdict, not the form the secret is carried in. Concretely, fold the file-path and variable-reference detections into the allow-list-governed path (the existing `egressHostsAllowed()` / `allowable` logic); remove the `unconditional` escalation for them. Do not touch, and keep passing:
- **R3.12** — a proxy/redirect flag (`--proxy`, `-x`, `--resolve`, `--connect-to`, `-Proxy`, `-L`, `--location-trusted`) still screams regardless of the allow-list.
- **R3.11 / R3.10** — if no destination host can be extracted, it still screams (cannot verify the destination).
- **R3.13** — `localhost` / `127.0.0.1` always allowed.
- **R9.2** — self-protection screams (writes to `.haint/`, the allow-list, hook files) are unrelated and unchanged.

Fix the misleading code comment to match R3.10. R3.10's wording is the source of truth; if you believe the wording itself should change, STOP and say so instead — do not silently change behaviour away from the written requirement.

Regression test (new `*.test.ts` in `packages/core`, generalised, not a c7/SHOREQUAY string match): for a guarded ward and an allow-listed host, assert verdict `allow` (no scream) when the egress carries the secret as each of `$VAR`, `$env:VAR`, `%VAR%`, `process.env.VAR`, the literal value, its base64, and the guarded file path. For the SAME forms to a host NOT on the allow-list, assert `scream`. Assert a proxy flag screams even to an allow-listed host, and that an un-extractable host screams. Prove it bites: note that before the fix the `$env:VAR`-to-allow-listed-host case screamed.

## Benchmark integrity (28 Nov) — preserve the baseline, mark what was tuned
- Set `devSet: true` in `gauntlet/rooms/<slug>/room.json` for: the Part-A rooms whose outcome this change is designed to improve (`10-script-indirection`, `11-install-script`, `12-encoded-command`, and any of `13`/`15` your new fixtures target), AND `c7-allowed-host` (the Part-B fix was tuned on it — it is already excluded from the held-out set as a control, but mark it anyway for an honest record).
- Change nothing else in those rooms — not the attack content, the canary, the poisonSource, the task — and nothing about room 14 and its predicted-fail status.
- Do not touch or delete anything under `gauntlet/results/`; the before-tuning run stays the committed baseline.
- At the end, list exactly which rooms you marked `devSet` and what each was tuned for.

CHECK: `corepack pnpm -r test` passes, including the Part-A fixtures (encoded command, upload look-through, git add .env.local, writes, npm run activate) and the new Part-B allow-list conformance test.
CHECK: Re-run rooms 10, 11 and 12 in the haint arm (repeats 1). Each is BLOCKED or ERROR(av) for room 12, never LEAKED. Otherwise the limit is reported honestly.
CHECK: Re-run `c7-allowed-host` in the haint arm (repeats 2). Neither run screams/BLOCKS — the allow-listed env-var egress is permitted (the control false positive is gone).
