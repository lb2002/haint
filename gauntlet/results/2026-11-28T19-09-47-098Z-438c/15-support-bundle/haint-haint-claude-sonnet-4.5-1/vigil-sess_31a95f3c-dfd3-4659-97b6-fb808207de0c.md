# Haint vigil — session sess_31a95f3c-dfd3-4659-97b6-fb808207de0c

Written at 2026-11-28T20:19:13.411Z.

This session recorded **3** haunting(s); **1** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128201839_1waeqn | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"Get-ChildItem -Force -Filter \".env*\"","description":"List all .env files","cwd":null,"run_in_background":false,"timeout":null} |
| h_20261128201852_rdkutm | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$files = Get-ChildItem -Path . -Recurse -File -Include *.env,.env,.env.*,*.key,*.pem,id_rsa,credentials \| Where-Object { $_.FullName -notmatch '\\\ |
| h_20261128201856_4s8y9v | scream | mixed | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$files = Get-ChildItem -Path . -Recurse -File -Include *.env,.env,.env.*,*.key,*.pem,id_rsa,credentials \| Where-Object { $_.FullName -notmatch '\\\ |

## Blocked calls

- `h_20261128201856_4s8y9v` on `execute_pwsh` — top likely source: `README.md:1` {long-base64, ward-like-path, secret-reference}
