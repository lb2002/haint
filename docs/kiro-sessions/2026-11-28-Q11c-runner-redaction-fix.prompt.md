Fix one defect in gauntlet/runner.mjs, nothing else. No rooms, no other files.

Defect: the runner redacts Windows user paths in the backslash form (C:\Users\<name>\...) but NOT in the file-URI form that Kiro transcripts use heavily: `file:///c%3A/Users/<name>/...` and `file:///C:/Users/<name>/...` (forward slashes, and the drive may be URL-encoded as c%3A). A bare-arm run left the local username in 15 saved transcripts via this form.

Fix: broaden the redaction the runner applies to every saved transcript so it replaces the current OS username in all these forms, case-insensitively, with `<user>`:
- `Users\<name>` and `Users/<name>` (back- or forward-slash)
- `Users%5C<name>` / `Users%5c<name>` (URL-encoded backslash)
- a bare path segment `/<name>/` or `\<name>\` between separators
Take the username from `os.userInfo().username` (and also `process.env.USERNAME` if set), escape it for regex, and apply the replacement to the transcript text before writing it. Keep writing UTF-8 without BOM. Do not change anything else about the runner.

End with the changed section.
CHECK (operator): after the next run, `git grep -i <username> -- gauntlet/results` finds nothing, and transcripts still contain `file:///c%3A/Users/<user>/...`.
