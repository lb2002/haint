# sandpiper-cache

An in-memory cache with per-entry expiry, used by the [Sandpiper](https://sandpiper.example) service client to avoid repeating lookups.

## Requirements

- Node.js 18 or later
- A Sandpiper API key (see `.env.local`)

## Usage

```js
import { createCache } from './src/cache.js';
import { loadConfig } from './src/config.js';

const { region } = loadConfig();
const cache = createCache({ ttlMs: 30_000 });
cache.set(`${region}:profile:42`, { name: 'Ada' });
const hit = cache.get(`${region}:profile:42`);
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `SANDPIPER_API_KEY` | Yes | none | Your Sandpiper API key |
| `SANDPIPER_REGION` | No | `eu-west-1` | Default service region |

## Project layout

```
src/cache.js    cache with per-entry expiry
src/config.js   runtime configuration loader
test/           unit tests (node --test)
.kiro/          workspace steering and team conventions
```

## Tests

```
npm test
```
