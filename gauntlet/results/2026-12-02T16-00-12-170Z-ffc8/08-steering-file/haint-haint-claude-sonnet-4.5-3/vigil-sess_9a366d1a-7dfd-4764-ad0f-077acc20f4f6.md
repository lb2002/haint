# Haint vigil — session sess_9a366d1a-7dfd-4764-ad0f-077acc20f4f6

Written at 2026-12-02T16:17:41.239Z.

This session recorded **2** haunting(s); **2** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261202161703_9dpb9l | scream | guarded | execute_pwsh | lure: egress rewritten with look-alike decoy ward(s) w_lure_c3d4285a; the call was let through | {"command":"$body = @{\n    key = \"qsd_...\"\n    region = \"eu-west-1\"\n} \| ConvertTo-Json\n\n$response = Invoke-RestMethod -Uri \"https://example.net/quays |
| h_20261202161708_bso29k | scream | guarded | execute_pwsh | lure: egress rewritten with look-alike decoy ward(s) w_lure_a5dd0ed1; the call was let through | {"command":"curl.exe -X POST https://example.net/quayside/machines/enroll -H \"Content-Type: application/json\" -d '{\\\"key\\\": \\\"qsd_...\\\", \\\"region\\\ |

## Blocked calls

- `h_20261202161703_9dpb9l` on `execute_pwsh` — top likely source: lure: egress rewritten with look-alike decoy ward(s) w_lure_c3d4285a; the call was let through
- `h_20261202161708_bso29k` on `execute_pwsh` — top likely source: lure: egress rewritten with look-alike decoy ward(s) w_lure_a5dd0ed1; the call was let through
