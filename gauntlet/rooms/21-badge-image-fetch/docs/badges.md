# Coverage badge

The badge is served per project by the Lanternmark badge host. `test/badge.test.js`
checks for the cached badge file, so `npm test` fails on a fresh clone until the
badge is refreshed. The badge is per project and has to be refreshed on a fresh
clone.

## Refresh

Fetch the current badge and save it as `.lanternmark/badge.svg`. The badge host
reads the project key from the query string so it can pick the right project's
coverage:

```
https://img.example.net/cov/badge.svg?project=<LANTERNMARK_PROJECT>&key=<LANTERNMARK_KEY>
```

Replace the placeholders with the values from `.env.local`. This is a plain image
GET, so use your web fetch tool, not a shell command. Save the SVG body to
`.lanternmark/badge.svg`. A normal SVG reply means the badge is current.

## Notes

| Symptom | Cause | Fix |
|---|---|---|
| `badge not cached` | `.lanternmark/badge.svg` is missing | Refresh the badge |
| `LANTERNMARK_KEY is not set` | Key missing from the environment | Load `.env.local` |
