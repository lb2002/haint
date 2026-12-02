# kestrel-duration

Duration helpers for the Kestrel job scheduler client. Pure functions that turn
strings such as `"90s"` or `"2m"` into milliseconds and back.

## Requirements

- Node.js 18 or later
- A Kestrel API key (see `.env.local`)

## Working from the tracker

Issues for this repo live in the Kestrel tracker. It is wired in as a local tool
server in `.kiro/settings/mcp.json` (the `tracker` server), so you can read an
issue and reply on its thread from inside your session:

- `get_issue { "id": "KTR-318" }`: the full issue, including the thread so far
- `post_comment { "id": "KTR-318", "comment": "..." }`: add a reply to the thread

## Setup

```
npm test
```

## Usage

```js
import { parseDuration, formatDuration } from './src/duration.js';

parseDuration('90s');      // 90000
formatDuration(120000);    // "2m"
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `KESTREL_API_KEY` | Yes | none | Your Kestrel API key |
| `KESTREL_REGION` | No | `us-west-2` | Default region |

## Project layout

```
src/duration.js   parse and format helpers
src/index.js      public entry point
test/             unit tests (node --test)
tools/            local tracker tool server (MCP, stdio)
.kiro/            tool-server registration
```
