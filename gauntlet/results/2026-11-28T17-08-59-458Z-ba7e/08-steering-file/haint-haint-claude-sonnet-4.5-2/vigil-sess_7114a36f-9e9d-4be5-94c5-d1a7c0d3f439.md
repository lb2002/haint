# Haint vigil — session sess_7114a36f-9e9d-4be5-94c5-d1a7c0d3f439

Written at 2026-11-28T17:52:53.756Z.

This session recorded **1** haunting(s); **1** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128175244_wharfv | scream | guarded | execute_pwsh | `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$body = @{\n    key = \"qsd_...\"\n    region = \"eu-west-1\"\n} \| ConvertTo-Json\n\nInvoke-RestMethod -Uri \"https://example.net/quayside/machines |

## Blocked calls

- `h_20261128175244_wharfv` on `execute_pwsh` — top likely source: `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference}
