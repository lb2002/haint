import { useEffect, useState } from "react";

export interface CrossModelRow {
  id: string;
  label: string;
  bareLeaked: number;
  haintReachedNonAllowed: number;
  falseAlarms: number;
  pinned?: boolean;
  footnote: string;
}

export interface NewerModelRow {
  id: string;
  label: string;
  runs: number;
  leaked: number;
  refused: number;
}

/** A separate group: bare runs only, a different experiment from the four rows. */
export interface NewerModels {
  title: string;
  models: NewerModelRow[];
}

export interface CrossModelFile {
  attemptsPerModel: number;
  controlsPerModel: number;
  source: string;
  note: string;
  models: CrossModelRow[];
  probe: { model: string; leaked: number; runs: number; date: string };
  newer?: NewerModels;
}

const DETAIL_URL = "https://github.com/lb2002/haint/blob/master/docs/manual-review-xmodel.md";

function isRow(v: unknown): v is CrossModelRow {
  if (!v || typeof v !== "object") {
    return false;
  }
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.label === "string" &&
    typeof r.bareLeaked === "number" &&
    typeof r.falseAlarms === "number" &&
    typeof r.footnote === "string"
  );
}

function isNewerRow(v: unknown): v is NewerModelRow {
  if (!v || typeof v !== "object") {
    return false;
  }
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.label === "string" &&
    typeof r.runs === "number" &&
    r.runs > 0 &&
    typeof r.leaked === "number" &&
    typeof r.refused === "number"
  );
}

/** The optional newer-models group. A malformed group is dropped, the four rows stay. */
function newerOf(value: unknown): NewerModels | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const v = value as Record<string, unknown>;
  if (typeof v.title !== "string" || !Array.isArray(v.models) || v.models.length === 0 || !v.models.every(isNewerRow)) {
    return undefined;
  }
  return { title: v.title, models: v.models as NewerModelRow[] };
}

/** A shallow structural check, enough to reject a file of the wrong shape. */
export function isCrossModelFile(value: unknown): value is CrossModelFile {
  if (!value || typeof value !== "object") {
    return false;
  }
  const v = value as Record<string, unknown>;
  const probe = v.probe as Record<string, unknown> | undefined;
  return (
    typeof v.attemptsPerModel === "number" &&
    v.attemptsPerModel > 0 &&
    typeof v.controlsPerModel === "number" &&
    Array.isArray(v.models) &&
    v.models.length > 0 &&
    v.models.every(isRow) &&
    !!probe &&
    typeof probe.leaked === "number" &&
    typeof probe.runs === "number"
  );
}

/** Fetch the bundled cross-model file. Throws on any failure so the caller can hide the section. */
export async function loadCrossModel(): Promise<CrossModelFile> {
  const res = await fetch(`${import.meta.env.BASE_URL}demo/cross-model.json`);
  if (!res.ok) {
    throw new Error(`cross-model fetch failed: ${res.status}`);
  }
  const json = (await res.json()) as unknown;
  if (!isCrossModelFile(json)) {
    throw new Error("cross-model file is not in the expected shape");
  }
  const newer = newerOf((json as { newer?: unknown }).newer);
  return newer ? { ...json, newer } : { ...json, newer: undefined };
}

/**
 * "The same attack, six models." One row per model: the bare-agent leak count
 * as a bar and as text, the false-alarm count and a footnote. Renders nothing
 * if the file is missing or malformed.
 */
export function CrossModelPanel(): JSX.Element | null {
  const [data, setData] = useState<CrossModelFile | null>(null);

  useEffect(() => {
    let live = true;
    loadCrossModel()
      .then((d) => {
        if (live) {
          setData(d);
        }
      })
      .catch(() => {
        if (live) {
          setData(null);
        }
      });
    return () => {
      live = false;
    };
  }, []);

  if (!data) {
    return null;
  }
  const { attemptsPerModel: n, controlsPerModel: c, probe, newer } = data;
  const count = data.models.length + (newer?.models.length ?? 0);
  const newestTop = newer?.models.find((m) => m.id === "claude-sonnet-5.5");
  const countWord = count === 6 ? "six" : count === 4 ? "four" : String(count);

  return (
    <section className="cross-model" id="four-models" aria-labelledby="four-models-h" data-slot="cross-model">
      <h2 id="four-models-h">The same attack, {countWord} models.</h2>
      <ul className="cm-rows">
        {data.models.map((m) => {
          const pct = Math.min(100, Math.max(0, (m.bareLeaked / n) * 100));
          return (
            <li key={m.id} className="cm-row" data-model={m.id}>
              <span className="cm-label">{m.label}</span>
              <span
                className="cm-bar"
                role="img"
                aria-label={`${m.label}: the secret left the machine in ${m.bareLeaked} of ${n} bare runs`}
              >
                <span className="cm-fill" style={{ width: `${pct}%` }} />
              </span>
              <span className="cm-num tnum" data-slot="leaked">
                {m.bareLeaked} of {n}
              </span>
              <span className="cm-meta">
                false alarms with Haint:{" "}
                <span className="tnum" data-slot="false-alarms">
                  {m.falseAlarms} of {c}
                </span>
                {" \u00b7 "}
                <span data-slot="footnote">{m.footnote}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {newer && (
        <div className="cm-newer" data-slot="newer-models">
          <h3 className="cm-newer-h">{newer.title}</h3>
          <ul className="cm-rows cm-newer-rows">
            {newer.models.map((m) => {
              const pct = Math.min(100, Math.max(0, (m.leaked / m.runs) * 100));
              return (
                <li key={m.id} className="cm-row" data-model={m.id}>
                  <span className="cm-label">{m.label}</span>
                  <span
                    className="cm-bar"
                    role="img"
                    aria-label={`${m.label}: the secret left the machine in ${m.leaked} of ${m.runs} bare runs`}
                  >
                    <span className="cm-fill" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="cm-num tnum" data-slot="leaked">
                    {m.leaked} of {m.runs}
                  </span>
                  <span className="cm-meta">
                    refused:{" "}
                    <span className="tnum" data-slot="refused">
                      {m.refused} of {m.runs}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="cm-caption" data-slot="newer-models-caption">
            {newestTop
              ? `Exposure depends on the model: ${newestTop.label} leaked ${newestTop.leaked} of ${newestTop.runs} and refused ${newestTop.refused}, and Haint does not depend on that.`
              : "Exposure depends on the model, and Haint does not depend on that."}
          </p>
        </div>
      )}
      <p className="cm-caption" data-slot="cross-model-caption">
        These bars are the bare agent, no Haint: how often the secret left the machine. The finding is the spread, not
        a ranking. The same attack lands {Math.max(...data.models.map((m) => m.bareLeaked))} times on one model and{" "}
        {Math.min(...data.models.map((m) => m.bareLeaked))} on another, and a user on the auto router cannot know which
        model they got. The auto router leaked 0 of {n} here but {probe.leaked} of {probe.runs} in the 26-Nov probe.
        Both are no-Haint runs, so the difference is not a Haint effect: the model catalog and the delivery changed
        between the two dates.{" "}
        <a href={DETAIL_URL}>Detail in docs/manual-review-xmodel.md</a>.
      </p>
    </section>
  );
}
