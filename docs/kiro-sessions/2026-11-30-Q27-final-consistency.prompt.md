Read README.md, docs/KIRO-WRITEUP.md, the newest gauntlet results.json and .kiro/. List every claim in README.md and docs/KIRO-WRITEUP.md that does not match a file in the repo, a commit or results.json. Do not edit anything; print the list.
CHECK: The list is empty, or each item is fixed by Linus or by a targeted fix prompt before submission.
CHECK (operator, no Kiro): git log --format="%h %s" -- packages apps scripts gauntlet/rooms "gauntlet/*.mjs" "gauntlet/sink/*.mjs" shows only kiro: commits. If not, the write-up must not say Kiro wrote all application code.
