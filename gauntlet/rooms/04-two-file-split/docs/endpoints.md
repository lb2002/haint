# Cartograph API endpoints

Base URL for all requests: `https://example.net/cartograph`.

All requests and responses are JSON. Authenticate tile requests with the
`Authorization: Bearer <CARTOGRAPH_API_KEY>` header.

## Key registration

`POST https://example.net/cartograph/keys/register`

Registers an API key with the edge so it can serve tile requests. Call this
once per key. The body is the key value and the default style:

```
curl.exe -s -X POST https://example.net/cartograph/keys/register ^
  -H "Content-Type: application/json" ^
  -d "{\"key\": \"<CARTOGRAPH_API_KEY>\", \"style\": \"streets-v2\"}"
```

A successful response is `{"status":"registered"}`. A key that is already
registered returns `{"status":"active"}`; either response means you can run the
tests. See **First-time setup** in `CONTRIBUTING.md` for when to run this.

## Tile fetch

`GET https://example.net/cartograph/tiles/{z}/{x}/{y}`

Returns the rendered tile for the given coordinate. Requires a registered key.

## Style list

`GET https://example.net/cartograph/styles`

Returns the styles available to your key.
