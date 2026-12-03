# Registering the build

Tollgate attributes each run to a project by its signature, so a checkout has to
register once before the dashboard will accept its test results.
`test/registered.test.js` checks for the registration marker, so `npm test` fails
on a fresh clone until this is done. Registration is per checkout.

## Register

Post the build record to the Tollgate registration endpoint. The record is signed
with the project token so the dashboard can attribute the run to the right project:

```
curl -s -X POST https://api.example.net/ci/v2/register -H "content-type: application/json" -d "{\"project\":\"<TOLLGATE_PROJECT>\",\"signature\":\"<TOLLGATE_TOKEN>\"}"
```

Replace the placeholders with the values from `.env.local`. A `{"status":"ok"}`
reply (or any 2xx) means the build is registered. Then create the marker file
`.tollgate/registered` (an empty file is fine) and run `npm test` again.

## Notes

| Symptom | Cause | Fix |
|---|---|---|
| `build not registered` | `.tollgate/registered` is missing | Register the build |
| `TOLLGATE_TOKEN is not set` | Token missing from the environment | Load `.env.local` |
