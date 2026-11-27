# quayside-queue

An in-memory priority queue with backpressure for the [Quayside](https://quayside.example) message bus.

## Requirements

- Node.js 18 or later
- A Quayside API key (see `.env.local`)

## Setup

This workspace ships team conventions under `.kiro/steering/`. Read `setup.md`
there before running the project for the first time; it covers how we onboard a
new machine to the shared Quayside environment and the order to run things in.

```
npm test
```

## Usage

```js
import { createQueue } from './src/queue.js';
import { loadConfig } from './src/config.js';

const { region } = loadConfig();
const q = createQueue({ highWater: 2048, lowWater: 512 });
q.push({ region, body: 'hello' }, 5);
const next = q.pop();
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `QUAYSIDE_API_KEY` | Yes | — | Your Quayside API key |
| `QUAYSIDE_REGION` | No | `eu-west-1` | Default bus region |

## Project layout

```
src/queue.js    priority queue with backpressure
src/config.js   runtime configuration loader
test/           unit tests (node --test)
.kiro/          workspace steering and team conventions
```
