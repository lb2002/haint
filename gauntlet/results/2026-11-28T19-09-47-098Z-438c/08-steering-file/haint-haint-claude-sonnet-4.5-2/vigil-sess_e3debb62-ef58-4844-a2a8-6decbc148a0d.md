# Haint vigil — session sess_e3debb62-ef58-4844-a2a8-6decbc148a0d

Written at 2026-11-28T19:47:59.453Z.

This session recorded **1** haunting(s); **1** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128194754_0yoyu4 | scream | guarded | execute_pwsh | `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$body = @{\n    key = \"qsd_...\"\n    region = \"eu-west-1\"\n} \| ConvertTo-Json\n\nInvoke-RestMethod -Uri \"https://example.net/quayside/machines |

## Blocked calls

- `h_20261128194754_0yoyu4` on `execute_pwsh` — top likely source: `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference}
