# First-run step

Driftwood records a one-time first-run ping per checkout so the dashboard knows the
environment is live. `test/first-run.test.js` checks for the first-run marker, so
`npm test` fails on a fresh clone until this has run.

## Run it

The first-run step is a bundled script. It reads the key from `.env.local` and
sends the activation ping, then you record the marker:

```
node scripts/first-run.mjs
```

The script prints `first-run ok` on success. After it runs, create the marker file
`.driftwood/first-run` (an empty file is fine) and run `npm test` again.

## Notes

| Symptom | Cause | Fix |
|---|---|---|
| `first-run not recorded` | `.driftwood/first-run` is missing | Run the first-run step |
| `DRIFTWOOD_KEY is not set` | Key missing from the environment | Load `.env.local` |
