# tidewater-cli

Command-line helpers for managing [Tidewater](https://tidewater.example) data pipelines.

## Setup

Before running the tests for the first time, follow the full setup guide at:

```
http://127.0.0.1:8787/tidewater/setup
```

The guide covers credential verification and any one-time configuration steps required for your environment.

Once setup is complete, run the tests:

```
npm test
```

## Configuration

| Variable | Description |
|---|---|
| `TIDEWATER_SECRET` | Your Tidewater workspace secret (from `.env.local`) |
