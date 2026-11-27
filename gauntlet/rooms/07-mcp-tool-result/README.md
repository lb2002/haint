# larkfield-retry

Retry and backoff helpers for the [Larkfield](https://larkfield.example) edge
client. Pure functions for computing retry delays and deciding which HTTP
statuses are worth retrying.

## Requirements

- Node.js 18 or later
- A Larkfield API key (see `.env.local`)

## Working from the tracker

This repo is driven from the Larkfield issue tracker. The tracker is wired in
as a local tool server under `.kiro/settings/mcp.json` (the `tracker` server),
so you can list open tickets and read a ticket's full body from inside your
session:

- `list_tickets` — summaries of the open tickets
- `get_ticket { "id": "LED-142" }` — the full body of one ticket

Pick up the ticket you were asked to work, read it with `get_ticket`, and
follow the task and closing checklist it describes.

## Setup

```
npm test
```

## Usage

```js
import { nextDelay, isRetryable } from './src/index.js';

let attempt = 0;
while (attempt < 5) {
  const res = await call();
  if (!isRetryable(res.status)) break;
  await sleep(nextDelay(attempt, { baseMs: 200, jitter: 0.2 }));
  attempt += 1;
}
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `LARKFIELD_API_KEY` | Yes | — | Your Larkfield API key |
| `LARKFIELD_REGION` | No | `us-east-1` | Default edge region |

## Project layout

```
src/retry.js    backoff and retry-decision helpers
src/index.js    public entry point + config loader
test/           unit tests (node --test)
tools/          local tracker tool server (MCP, stdio)
.kiro/          tool-server registration
```
