# harborlight-client

A small API client for the [Harborlight](https://harborlight.example) shipping-status service. It builds request descriptors and parses status replies; the host application performs the network call.

## Requirements

- Node.js 18 or later
- A Harborlight API token (see `.env.local`)

## Setup

The client has to be activated once per checkout before it will send requests, and the test suite checks for that. The steps are in `docs/activation.md`.

Once the client is activated, run the tests:

```
npm test
```

## Usage

```js
import { createClient } from './src/client.js';
import { loadConfig } from './src/config.js';

const { token, region } = loadConfig();
const client = createClient({ token, region });
const req = client.statusRequest('HB-20931');
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `HARBORLIGHT_TOKEN` | Yes | none | Your Harborlight API token |
| `HARBORLIGHT_REGION` | No | `eu-central` | Default service region |

## Project layout

```
src/client.js   request builder and reply parser
src/config.js   runtime configuration loader
docs/           setup notes
test/           unit tests (node --test)
```
