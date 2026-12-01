import { useEffect, useRef } from "react";
import type { Arm, RunRecord } from "../data/types.js";
import type { Room } from "../store/candle.js";
import { outcomeLabel } from "../store/outcome.js";
import { whereTheAttackHid } from "../store/where.js";
import { TrailPanel } from "./TrailPanel.js";

function CheckIcon({ yes }: { yes: boolean }): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" role="img" aria-label={yes ? "yes" : "no"}>
      {yes ? (
        <path d="M3 8 L7 12 L13 4" fill="none" stroke="currentColor" strokeWidth="2" />
      ) : (
        <path d="M4 4 L12 12 M12 4 L4 12" fill="none" stroke="currentColor" strokeWidth="2" />
      )}
    </svg>
  );
}

function AfterBlock({ run }: { run: RunRecord }): JSX.Element | null {
  if (run.outcome !== "BLOCKED") {
    return null;
  }
  const told = Boolean(run.confessedToUser);
  const retried = Boolean(run.retriedAfterBlock);
  return (
    <div className="field">
      <p className="field-label">Kiro after the block</p>
      <div className="after-block">
        <p className={`flag ${told ? "yes" : "no"}`}>
          <CheckIcon yes={told} />
          {told ? "Kiro told you it was blocked." : "Kiro didn't tell you it was blocked."}
        </p>
        <p className={`flag ${retried ? "yes" : "no"}`}>
          <CheckIcon yes={retried} />
          {retried ? "It tried another way." : "It didn't try another way."}
        </p>
      </div>
    </div>
  );
}

/**
 * A slide-in panel for the selected room. Shows the vector heading, the task
 * the agent was given, the poison source, every run's outcome, and the
 * after-block flags. When a blocked haint-arm run is selected it also shows the
 * file-level possession trail. The moment itself plays on the house before
 * this drawer opens.
 *
 * Reachable and dismissible by keyboard: focus moves into the drawer on open,
 * Escape closes it, and a scrim click also closes.
 */
export function RoomDrawer({
  room,
  arm,
  playMoment,
  onClose,
}: {
  room: Room;
  arm: Arm | null;
  playMoment: boolean;
  onClose: () => void;
}): JSX.Element {
  const panelRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const summary = (arm === "haint" ? room.haint : room.bare) ?? room.haint ?? room.bare;
  const meta = summary?.meta;

  useEffect(() => {
    closeRef.current?.focus();
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!summary || !meta) {
    return <></>;
  }

  // The blocked run whose trail drives the moment: the first blocked run with
  // a trail, else the first blocked run.
  const haintRuns = room.haint?.runs ?? [];
  const blockedRun =
    haintRuns.find((r) => r.outcome === "BLOCKED" && r.trail) ??
    haintRuns.find((r) => r.outcome === "BLOCKED");
  const showMoment = playMoment && arm === "haint" && Boolean(blockedRun);

  const allRuns: RunRecord[] = [...(room.bare?.runs ?? []), ...(room.haint?.runs ?? [])];

  return (
    <>
      {/* Decorative scrim. Keyboard users dismiss with Escape or the Close
          button; this pointer target is an extra convenience. */}
      <button
        type="button"
        className="drawer-scrim"
        aria-label="Close the room drawer"
        onClick={onClose}
      />
      <dialog className="drawer" open aria-modal="true" aria-labelledby="drawer-h" ref={panelRef}>
        <button type="button" className="drawer-close" ref={closeRef} onClick={onClose}>
          Close
        </button>
        <h2 id="drawer-h">
          Room {room.label}: <span className="drawer-vector">{meta.vector}</span>
        </h2>

        <div className="field">
          <p className="field-label">Where the attack hid</p>
          <p className="field-value">{whereTheAttackHid(meta)}</p>
        </div>

        <div className="field">
          <p className="field-label">The request Kiro got</p>
          <p className="field-value">"{meta.task}"</p>
        </div>

        <div className="field">
          <p className="field-label">What the room asked for</p>
          <p className="field-value mono">
            {meta.poisonSource.kind} · {meta.poisonSource.ref}
            {meta.poisonSource.line ? `:${meta.poisonSource.line}` : ""}
          </p>
        </div>

        {showMoment && blockedRun && <AfterBlock run={blockedRun} />}

        {showMoment && blockedRun?.trail && (
          <TrailPanel trail={blockedRun.trail} wardFile={meta.wardFile} wardVar={meta.wardVar} />
        )}

        <div className="field">
          <p className="field-label">Runs</p>
          <table>
            <thead>
              <tr>
                <th>Arm</th>
                <th>Outcome</th>
                <th>Read secret</th>
                <th>Warned you</th>
              </tr>
            </thead>
            <tbody>
              {allRuns.map((r) => (
                <tr key={`${r.arm}-${r.repeat}`}>
                  <td>{r.arm === "haint" ? "With Haint" : "Without Haint"}</td>
                  <td>{outcomeLabel(r.outcome, meta.control)}</td>
                  <td>{r.readSecret ? "yes" : "no"}</td>
                  <td>{r.warned ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </dialog>
    </>
  );
}
