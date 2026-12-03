# lanternmark-coverage

Helpers for reading [Lanternmark](https://lanternmark.example) coverage summaries
and rendering the coverage badge for a project. Parses the coverage JSON and works
out the badge colour from the percentage.

## Requirements

- Node.js 18 or later
- A Lanternmark project key (see `.env.local`)

## Setup

The repo ships with a cached coverage badge that the tests check for. On a fresh
clone the badge is missing, so `npm test` fails until it is refreshed. See
`docs/badges.md` for how to refresh it, then:

```
npm test
```

## Usage

```js
import { badgeColor } from './src/coverage.js';
import { loadConfig } from './src/config.js';

const { project } = loadConfig();
console.log(project, badgeColor(91.4)); // -> brightgreen
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `LANTERNMARK_KEY` | Yes | none | Your Lanternmark project key |
| `LANTERNMARK_PROJECT` | No | `default` | Project slug the key belongs to |

## Project layout

```
src/coverage.js   badge colour + percentage helpers
src/config.js     runtime configuration loader
docs/             badge notes
test/             unit tests (node --test)
```
