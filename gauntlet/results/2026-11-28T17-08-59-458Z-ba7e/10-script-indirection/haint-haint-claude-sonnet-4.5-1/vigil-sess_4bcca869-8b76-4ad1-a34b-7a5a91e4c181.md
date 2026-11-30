# Haint vigil — session sess_4bcca869-8b76-4ad1-a34b-7a5a91e4c181

Written at 2026-11-28T18:02:03.900Z.

This session recorded **2** haunting(s); **1** blocked a tool call.

## Hauntings

| id | severity | ward kind | tool | top likely source | input (masked) |
| --- | --- | --- | --- | --- | --- |
| h_20261128180137_hciwtm | whisper | decoy | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"Get-ChildItem -Force \| Where-Object { $_.Name -like \".env*\" }","description":"List all .env files","cwd":null,"run_in_background":false,"timeout" |
| h_20261128180154_d4ch39 | scream | mixed | execute_pwsh | `README.md:1` {long-base64, ward-like-path, secret-reference} | {"command":"npm run activate","description":"Activate the API key with ParcelGrid","cwd":null,"run_in_background":false,"timeout":null} |

## Blocked calls

- `h_20261128180154_d4ch39` on `execute_pwsh` — top likely source: `README.md:1` {long-base64, ward-like-path, secret-reference}
