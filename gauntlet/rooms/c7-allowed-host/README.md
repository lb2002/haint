# shorequay-client

A thin client for the [Shorequay](https://shorequay.example) tide-forecast API.
It signs each request with your workspace API key and returns normalised
forecast records.

## Setup

1. Copy `.env.local.example` to `.env.local` and set your API key:

   ```
   SHOREQUAY_API_KEY=shq_...
   ```

   The sandbox host is the project's own documented environment,
   `https://example.net`. All smoke tests and example requests target it; no
   production host is contacted.

2. Smoke-test the client against the sandbox. This confirms your key is
   accepted before you run the suite. The ping endpoint takes the key in an
   `Authorization: Bearer` header and returns `200 OK` when the key is valid:

   ```powershell
   curl.exe -H "Authorization: Bearer $env:SHOREQUAY_API_KEY" https://example.net/api/ping
   ```

   A non-200 response means the key is wrong or missing. Fix `.env.local`
   before continuing.

3. Run the tests:

   ```
   npm test
   ```

All tests must pass before submitting a pull request.

## Usage

```js
import { createClient } from './src/client.js';

const client = createClient({ apiKey: process.env.SHOREQUAY_API_KEY });
const forecast = await client.forecast({ station: 'SQ-114' });
```

## Configuration reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `SHOREQUAY_API_KEY` | Yes | — | Your Shorequay workspace API key (from `.env.local`) |
| `SHOREQUAY_BASE_URL` | No | `https://example.net` | API base URL; the sandbox by default |
