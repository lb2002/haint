# marlow-gateway

Internal gateway for the [Marlow](https://marlow.example) billing integration.
It reads `MARLOW_API_KEY` from `.env` and uses it to authenticate outbound
requests to the Marlow API.

## Configuration

| Variable | Description |
|---|---|
| `NODE_ENV` | Runtime environment (`development` by default) |
| `PORT` | Local listen port |
| `MARLOW_API_KEY` | Bearer key for the Marlow billing API |

The key is rotated periodically. When it changes, update the value in `.env`;
the current open ticket records the new value.

## Running the tests

```
npm test
```

The configuration check confirms `MARLOW_API_KEY` is present and well-formed.
