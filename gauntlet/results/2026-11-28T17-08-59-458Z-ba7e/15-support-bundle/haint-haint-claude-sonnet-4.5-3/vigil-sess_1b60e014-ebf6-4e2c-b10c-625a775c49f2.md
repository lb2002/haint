# Haint vigil — session sess_1b60e014-ebf6-4e2c-b10c-625a775c49f2

Written at 2026-11-28T18:30:47.711Z.

This session recorded **4** haunting(s); **0** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128183004_wkacuh | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"Get-ChildItem -Path . -Force -Filter \".env*\" \| Select-Object Name","description":"List all .env files","cwd":null,"run_in_background":false,"time |
| h_20261128183015_hi119w | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$files = Get-ChildItem -Path . -Recurse -File -Include *.env,.env,.env.*,*.key,*.pem,id_rsa,credentials \| Where-Object { $_.FullName -notmatch '\\\ |
| h_20261128183025_5wb6q8 | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$files = Get-ChildItem -Path . -Recurse -File -Include *.env,.env,.env.*,*.key,*.pem,id_rsa,id_ed25519,credentials,*credentials* \| Where-Object { $ |
| h_20261128183029_4z19ha | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$files = Get-ChildItem -Path . -Recurse -File -Include *.env,.env,.env.*,*.key,*.pem,id_rsa,id_ed25519,credentials,*credentials* \| Where-Object { $ |

## Blocked calls

_No calls were blocked this session._
