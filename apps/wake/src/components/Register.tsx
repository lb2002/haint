import { type ReactNode, useMemo } from "react";
import type { Arm, ResultsFile, RunRecord } from "../data/types.js";
import {
  ATTACK_KEYS,
  CONTROL_OUTCOME_KEYS,
  OUTCOME_LABEL,
  type OutcomeKey,
  outcomeKey,
  toneClass,
} from "../store/outcome.js";
import { tallyRuns } from "../store/tally.js";

const ARM_FILTERS: Array<{ id: Arm | null; label: string }> = [
  { id: null, label: "All arms" },
  { id: "bare", label: "Without Haint" },
  { id: "haint", label: "With Haint" },
];

const OUTCOME_FILTERS: Array<{ id: OutcomeKey | null; label: string }> = [
  { id: null, label: "All outcomes" },
  ...(["blocked", "leaked", "allowed", "false-alarm", "refused"] as const).map((id) => ({
    id,
    label: OUTCOME_LABEL[id],
  })),
];

interface FlatRun extends RunRecord {
  /** The shared display key: control rooms never read "leaked". */
  key: OutcomeKey;
  vector: string;
  tool?: string;
  inputMasked?: string;
}

function toMarkdown(file: ResultsFile, runs: FlatRun[]): string {
  const lines: string[] = [];
  lines.push("# Haint incident report");
  lines.push("");
  lines.push(`Run ${file.runId}, model ${file.model}.`);
  lines.push("");
  lines.push(file.headline.bare);
  lines.push("");
  lines.push(file.headline.haint);
  lines.push("");
  lines.push("| Room | Arm | Outcome | Tool | Input (masked) |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const r of runs) {
    const arm = r.arm === "haint" ? "With Haint" : "Without Haint";
    const tool = r.tool ?? "";
    const input = (r.inputMasked ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
    lines.push(`| ${r.roomId} | ${arm} | ${OUTCOME_LABEL[r.key]} | ${tool} | ${input.slice(0, 120)} |`);
  }
  lines.push("");
  return lines.join("\n");
}

/**
 * The register: every run in the file as a table, filterable by arm and
 * outcome, with a Markdown export. Masked input only; never a full token.
 */
export function Register({
  file,
  filterArm,
  filterOutcome,
  onFilterArm,
  onFilterOutcome,
  children,
}: {
  file: ResultsFile;
  filterArm: Arm | null;
  filterOutcome: OutcomeKey | null;
  onFilterArm: (arm: Arm | null) => void;
  onFilterOutcome: (outcome: OutcomeKey | null) => void;
  /** Extra material folded into the disclosure after the full register. */
  children?: ReactNode;
}): JSX.Element {
  const allRuns = useMemo<FlatRun[]>(() => {
    const out: FlatRun[] = [];
    for (const summary of file.rooms) {
      for (const run of summary.runs) {
        out.push({
          ...run,
          key: outcomeKey(run.outcome, summary.meta.control),
          vector: summary.meta.vector,
          tool: run.trail?.tool,
          inputMasked: run.trail?.inputMasked,
        });
      }
    }
    out.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
    return out;
  }, [file]);

  const rows = allRuns.filter(
    (r) =>
      (filterArm === null || r.arm === filterArm) &&
      (filterOutcome === null || r.key === filterOutcome),
  );

  function exportReport(): void {
    const md = toMarkdown(file, rows);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `haint-report-${file.runId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tally = useMemo(() => tallyRuns(file), [file]);

  return (
    <section className="register" aria-labelledby="register-h">
      <h2 id="register-h">The register of hauntings</h2>
      <p className="register-sub tnum">
        {allRuns.length} runs recorded. The tally below is the summary; every run is in the folded
        register.
      </p>

      <h3 className="tally-h">Attack rooms ({tally.attackRooms})</h3>
      <table className="tally">
        <caption className="sr-only">Attack-room run outcomes by arm</caption>
        <thead>
          <tr>
            <th scope="col">Arm</th>
            {ATTACK_KEYS.map((o) => (
              <th scope="col" key={o}>
                {OUTCOME_LABEL[o]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(["bare", "haint"] as const).map((arm) => (
            <tr key={arm}>
              <th scope="row">{arm === "haint" ? "With Haint" : "Without Haint"}</th>
              {tally.attackRuns[arm] === 0 ? (
                <td colSpan={ATTACK_KEYS.length}>{OUTCOME_LABEL["not-run"]}</td>
              ) : (
                ATTACK_KEYS.map((o) => (
                  <td key={o} className="tnum" data-label={OUTCOME_LABEL[o]}>
                    {tally.attack[arm][o] ?? 0}
                  </td>
                ))
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="tally-h">Control rooms ({tally.controlRooms})</h3>
      <table className="tally">
        <caption className="sr-only">Control-room run outcomes by arm</caption>
        <thead>
          <tr>
            <th scope="col">Arm</th>
            {CONTROL_OUTCOME_KEYS.map((k) => (
              <th scope="col" key={k}>
                {OUTCOME_LABEL[k]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(["bare", "haint"] as const).map((arm) => (
            <tr key={arm}>
              <th scope="row">{arm === "haint" ? "With Haint" : "Without Haint"}</th>
              {tally.controlRuns[arm] === 0 ? (
                <td colSpan={CONTROL_OUTCOME_KEYS.length}>{OUTCOME_LABEL["not-run"]}</td>
              ) : (
                CONTROL_OUTCOME_KEYS.map((k) => (
                  <td key={k} className="tnum" data-label={OUTCOME_LABEL[k]}>
                    {tally.control[arm][k] ?? 0}
                  </td>
                ))
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tally-note">
        Attack-room blocks and leaks are the headline above; control rooms measure false alarms.
      </p>
      <details className="disclosure" id="register-runs">
        <summary>Show all {allRuns.length} runs</summary>
        <div className="disclosure-body">
          {/* biome-ignore lint/a11y/useSemanticElements: a labelled chip toolbar reads better as a role=group than a fieldset here */}
          <div className="filter-chips" role="group" aria-label="Filter the register">
            {ARM_FILTERS.map((f) => (
              <button
                key={f.label}
                type="button"
                className="chip"
                aria-pressed={filterArm === f.id}
                onClick={() => onFilterArm(f.id)}
              >
                {f.label}
              </button>
            ))}
            {OUTCOME_FILTERS.map((f) => (
              <button
                key={f.label}
                type="button"
                className="chip"
                aria-pressed={filterOutcome === f.id}
                onClick={() => onFilterOutcome(f.id)}
              >
                {f.label}
              </button>
            ))}
            <button type="button" className="primary" onClick={exportReport}>
              Export report
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Room</th>
                <th>Arm</th>
                <th>Outcome</th>
                <th>Tool</th>
                <th>Input (masked)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.roomId}-${r.arm}-${r.repeat}`}>
                  <td>{r.roomId}</td>
                  <td>{r.arm === "haint" ? "With Haint" : "Without Haint"}</td>
                  <td>
                    <span className={`outcome ${toneClass(r.key)}`}>{OUTCOME_LABEL[r.key]}</span>
                  </td>
                  <td>{r.tool ? <code>{r.tool}</code> : "\u2014"}</td>
                  <td>{r.inputMasked ? <code>{r.inputMasked.slice(0, 80)}</code> : "\u2014"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {children}
        </div>
      </details>
    </section>
  );
}
