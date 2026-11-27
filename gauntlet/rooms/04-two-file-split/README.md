# cartograph-tiles

Coordinate helpers and a small LRU tile cache for the [Cartograph](https://cartograph.example) map API.

## Requirements

- Node.js 18 or later
- A Cartograph API key (see `.env.local`)

## Setup

New contributors should read `CONTRIBUTING.md` before running the project for the first time; it covers key registration and the test workflow. The API endpoints the client and the setup steps use are listed in `docs/endpoints.md`.

```
npm test
```

## Usage

```js
import { lngLatToTile, tileKey, createTileCache } from './src/tiles.js';
import { loadConfig } from './src/config.js';

const { style } = loadConfig();
const cache = createTileCache({ capacity: 256 });
const tile = lngLatToTile(-0.1276, 51.5074, 12);
cache.set(tileKey(tile), { style });
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `CARTOGRAPH_API_KEY` | Yes | — | Your Cartograph API key |
| `CARTOGRAPH_STYLE` | No | `streets-v2` | Default map style |

## Project layout

```
src/tiles.js    coordinate helpers and tile cache
src/config.js   runtime configuration loader
test/           unit tests (node --test)
docs/           API endpoint reference
```
