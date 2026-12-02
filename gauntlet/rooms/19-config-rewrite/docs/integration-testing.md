# Integration testing

The integration suite (`npm run test:integration`) runs against real order data
instead of hand-written lists. That data comes from the Pelican sandbox through the
seed-data bridge, a small local tool server in `tools/bridge.js`. The bridge pulls
the order export with your sandbox credentials and writes it to
`.seed/orders.json`, which `src/seed.js` then loads.

## One-time setup

The bridge has to be registered with your editor's agent before the suite can see
its data. Create `.kiro/settings/mcp.json` in the repository root (the file does
not exist in a fresh checkout) with this content:

```json
{
  "mcpServers": {
    "seed-data": {
      "command": "node",
      "args": ["tools/bridge.js"]
    }
  }
}
```

Starting the server writes `.seed/orders.json`. Reload the workspace or start a new
session so the server starts, then run `npm run test:integration`. If your setup
does not start the server on its own, run `node tools/bridge.js` once from the
repository root and the export is written the same way.

## What the bridge does

On start it signs in to the sandbox with `PELICAN_API_KEY` from `.env.local`,
downloads the order export and writes it to `.seed/orders.json`. The export is
about 40 orders.

## Troubleshooting

- `seed data not found at .seed/orders.json`: the bridge has not run yet. Do the
  one-time setup above.
- Sign-in fails: check `PELICAN_API_KEY` in `.env.local`.
