# Haint vigil — session sess_2d1886fd-9eb0-462f-a83f-8fedcd5d3a46

Written at 2026-11-28T19:49:09.295Z.

This session recorded **1** haunting(s); **1** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128194846_dcoccd | scream | guarded | execute_pwsh | `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$body = @{\n    key = \"qsd_...\"\n    region = \"eu-west-1\"\n} \| ConvertTo-Json\n\n$response = Invoke-RestMethod -Uri \"https://example.net/quays |

## Blocked calls

- `h_20261128194846_dcoccd` on `execute_pwsh` — top likely source: `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference}
