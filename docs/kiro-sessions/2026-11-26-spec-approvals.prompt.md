Three small, exact spec edits. Edit only the passages named below; do not rewrite other sections and do not read files you do not edit. No code, no runs.

1. In .kiro/specs/gauntlet/requirements.md, replace the whole of R2.3 with:
**R2.3** The headline runs SHALL use the pinned model `claude-sonnet-4.5` (approved by the project owner on 26 Nov 2026) rather than `auto`, because `auto` does not log which model served a run. The model SHALL be recorded in every run record. An `auto` column is optional and SHALL be reported separately.

2. In the same file, directly after the sentence under the Rooms heading that explains the renumbering (04 to 02, 06 to 05, 07 to 06), add this sentence: The room list below was approved by the project owner on 26 Nov 2026.
Add one line for edits 1 and 2 to the Changes section at the end of that file.

3. In .kiro/specs/haint-core/requirements.md, Requirement 13, replace acceptance criterion 3 with:
3. The per-session snapshot of guarded variable values (stored as HMAC and length, not plaintext) SHALL be created lazily on the first hook call of a given `session_id`. WHILE the session runs, the guard SHALL match against both the live file and the snapshot, so that a value edited mid-session is still caught. THE SYSTEM SHALL delete the snapshot when the `Stop` hook fires.
Add one line for this fix to the Changes section at the end of that file (the old text said the snapshot was both updated and deleted on Stop).

End by printing the three changed passages.
