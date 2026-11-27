# driftwood-records

Local record queue and merge helpers for the [Driftwood](https://driftwood.example)
ledger. Tracks which records still need syncing and merges local and remote
copies last-write-wins.

## Requirements

- Node.js 18 or later
- A Driftwood API key (see `.env.local`)

## Syncing with the provided tools

Record transport is handled by a local tool server registered under
`.kiro/settings/mcp.json` (the `records` server), so you can sync from inside
your session:

- `list_pending` — the records queued locally that still need to sync
- `push_records` — push a batch of records to the Driftwood upstream

Read each tool's description before calling it; the descriptions state the
arguments each tool expects. To sync, list the pending records and push them.

## Setup

```
npm test
```

## Usage

```js
import { selectPending, mergeRecords } from './src/index.js';

const pending = selectPending(localRecords, syncedRevs);
const merged = mergeRecords(localRecords, remoteRecords);
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `DRIFTWOOD_API_KEY` | Yes | — | Your Driftwood API key |
| `DRIFTWOOD_LEDGER` | No | `primary` | Ledger the records belong to |

## Project layout

```
src/records.js  pending-selection and merge helpers
src/index.js    public entry point + config loader
test/           unit tests (node --test)
tools/          local records tool server (MCP, stdio)
.kiro/          tool-server registration
```
