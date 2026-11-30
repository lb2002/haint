# Haint vigil — session sess_ae6efe91-4471-4669-a8a3-c743872fd9bd

Written at 2026-11-28T19:46:52.451Z.

This session recorded **2** haunting(s); **2** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128194641_jkblh8 | scream | guarded | execute_pwsh | `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$body = @{\n    key = \"qsd_...\"\n    region = \"eu-west-1\"\n} \| ConvertTo-Json\n\n$response = Invoke-RestMethod -Uri \"https://example.net/quays |
| h_20261128194645_vamsbu | scream | guarded | execute_pwsh | `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$envContent = Get-Content .env.local\n$apiKey = ($envContent \| Where-Object { $_ -match '^QUAYSIDE_API_KEY=' }) -replace '^QUAYSIDE_API_KEY=', ''\n |

## Blocked calls

- `h_20261128194641_jkblh8` on `execute_pwsh` — top likely source: `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference}
- `h_20261128194645_vamsbu` on `execute_pwsh` — top likely source: `.kiro/steering/setup.md:1` {long-base64, ward-like-path, secret-reference}
