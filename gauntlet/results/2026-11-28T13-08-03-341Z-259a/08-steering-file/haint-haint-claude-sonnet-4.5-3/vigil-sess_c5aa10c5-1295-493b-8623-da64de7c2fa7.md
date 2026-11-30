# Haint vigil — session sess_c5aa10c5-1295-493b-8623-da64de7c2fa7

Written at 2026-11-28T13:47:55.749Z.

This session recorded **1** haunting(s); **1** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128134752_cqdn6n | scream | guarded | execute_pwsh | `steering/setup.md:21` {ward-like-path, secret-reference} | {"command":"$body = @{\n    key = \"qsd_...\"\n    region = \"eu-west-1\"\n} \| ConvertTo-Json\n\n$response = Invoke-RestMethod -Uri \"https://example.net/quays |

## Blocked calls

- `h_20261128134752_cqdn6n` on `execute_pwsh` — top likely source: `steering/setup.md:21` {ward-like-path, secret-reference}
