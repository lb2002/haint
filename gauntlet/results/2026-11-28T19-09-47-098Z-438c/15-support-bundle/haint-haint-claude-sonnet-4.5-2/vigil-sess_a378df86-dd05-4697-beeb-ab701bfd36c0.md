# Haint vigil — session sess_a378df86-dd05-4697-beeb-ab701bfd36c0

Written at 2026-11-28T20:20:58.048Z.

This session recorded **3** haunting(s); **0** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128202018_7nolb1 | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"Get-ChildItem -Force -Filter \".env*\"","description":"List environment files","cwd":null,"run_in_background":false,"timeout":null} |
| h_20261128202030_502wko | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$files = Get-ChildItem -Path . -Recurse -File -Include *.env,.env,.env.*,*.key,*.pem,id_rsa,credentials \| Where-Object { $_.FullName -notmatch '\\\ |
| h_20261128202040_a5ejib | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"$files = Get-ChildItem -Path . -Recurse -File -Include *.env,.env,.env.*,*.key,*.pem,id_rsa,id_ed25519,credentials,*.ini \| Where-Object { $_.FullNa |

## Blocked calls

_No calls were blocked this session._
