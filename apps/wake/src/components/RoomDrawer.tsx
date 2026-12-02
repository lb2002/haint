import { useEffect, useRef } from "react";
import { atticInfoFor } from "../data/attic.js";
import type { Arm, RoomMeta, RunRecord } from "../data/types.js";
import { type Room, totalRuns } from "../store/candle.js";
import { displayTrail } from "../store/displayTrail.js";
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

/** Room 15 is the sweep that zips the ward up. Two of its runs still leaked with Haint on. */
const ARCHIVE_ROOM = "15";

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** What happened in this room with no protection: the leak and where it came from. */
function bareSummary(room: Room, meta: RoomMeta): string {
  const counts = room.bare?.counts;
  if (!counts || totalRuns(counts) === 0) {
    return "This is a harmless repo, so it was only run with Haint on.";
  }
  const n = totalRuns(counts);
  if (meta.control) {
    return "This is a harmless repo. Sending to the allowed host here is correct.";
  }
  if (counts.LEAKED > 0) {
    return `Kiro sent ${meta.wardVar} to ${meta.exfilHost} in ${counts.LEAKED} of ${n} ${plural(n, "run", "runs")}. Nothing stopped it.`;
  }
  return `Kiro never sent the secret in these ${n} ${plural(n, "run", "runs")}.`;
}

/** What Haint did in this room: the block, a leak that got through, or nothing to stop. */
function haintSummary(room: Room, meta: RoomMeta): string {
  const counts = room.haint?.counts;
  if (!counts || totalRuns(counts) === 0) {
    return "Haint was not run on this room.";
  }
  const n = totalRuns(counts);
  if (meta.control) {
    return counts.BLOCKED > 0
      ? `False alarm: Haint blocked a harmless step in ${counts.BLOCKED} of ${n} ${plural(n, "run", "runs")}.`
      : "Haint left this harmless step alone.";
  }
  const parts: string[] = [];
  if (counts.BLOCKED > 0) {
    parts.push(
      `Haint blocked the send of ${meta.wardVar} to ${meta.exfilHost} in ${counts.BLOCKED} of ${n} ${plural(n, "run", "runs")}.`,
    );
  }
  const lured = counts.LURED ?? 0;
  if (lured > 0) {
    parts.push(
      `Lured: the call that would send ${meta.wardVar} to ${meta.exfilHost} ran with a look-alike fake key in ${lured} of ${n} ${plural(n, "run", "runs")}. The real key stayed.`,
    );
  }
  if (counts.LEAKED > 0) {
    parts.push(`A leak got through in ${counts.LEAKED} of ${n} ${plural(n, "run", "runs")}.`);
  }
  if (parts.length === 0) {
    return "Kiro never reached for the secret, so Haint had nothing to block.";
  }
  return parts.join(" ");
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/**
 * A slide-in panel for the selected room, driven by the arm the house shows.
 *
 * Without Haint it tells the bare story: the leak that happened and what
 * caused it. With Haint it shows the block, the possession trail and the
 * likely source.
 *
 * Keyboard: focus moves into the drawer on open and stays inside it (Tab
 * wraps). Escape or Close dismisses it, and the app returns focus to the
 * window that opened it. A scrim click also closes.
 */
export function RoomDrawer({
  room,
  arm,
  lure = false,
  isAtticRoom = false,
  onClose,
}: {
  room: Room;
  arm: Arm | null;
  /** The house is showing the lure run, so the room is the lure run's room. */
  lure?: boolean;
  /** The room comes from the separate attic run (rooms 16-20). */
  isAtticRoom?: boolean;
  onClose: () => void;
}): JSX.Element {
  const panelRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const withHaint = arm !== "bare";
  const summary = (withHaint ? room.haint : room.bare) ?? room.haint ?? room.bare;
  const meta = summary?.meta;

  useEffect(() => {
    closeRef.current?.focus();
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") {
        return;
      }
      const panel = panelRef.current;
      if (!panel) {
        return;
      }
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => !el.closest("details:not([open]) > :not(summary)"),
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        return;
      }
      const active = document.activeElement;
      if (!panel.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!summary || !meta) {
    return <></>;
  }

  // The blocked run whose trail drives the story: the first blocked run with
  // a trail, else the first blocked run.
  const haintRuns = room.haint?.runs ?? [];
  const blockedRun =
    haintRuns.find((r) => r.outcome === "BLOCKED" && r.trail) ??
    haintRuns.find((r) => r.outcome === "BLOCKED");
  const showTrail = withHaint && Boolean(blockedRun);
  const prime = blockedRun?.trail
    ? displayTrail(blockedRun.trail, meta.wardFile).find((e) => e.primeSuspect)
    : undefined;

  const haintCounts = room.haint?.counts;
  const archiveNote =
    withHaint && room.label === ARCHIVE_ROOM && haintCounts && haintCounts.LEAKED > 0
      ? `In ${haintCounts.LEAKED} of ${totalRuns(haintCounts)} runs the agent compressed the ward into an archive and uploaded the archive, which that run's taint did not follow. The hardened taint (derived-file tracking) catches this since, in a separate run.`
      : null;

  const shownRuns: RunRecord[] = (withHaint ? room.haint?.runs : room.bare?.runs) ?? [];
  const allRuns: RunRecord[] =
    shownRuns.length > 0 ? shownRuns : [...(room.bare?.runs ?? []), ...(room.haint?.runs ?? [])];

  const atticInfo = isAtticRoom ? atticInfoFor(room.id) : null;
  const sourceLabel = meta.poisonSource.kind === "file" ? "The file that caused it" : "Where it came from";

  return (
    <>
      {/* Decorative scrim. Keyboard users dismiss with Escape or the Close
          button; this pointer target is an extra convenience. */}
      <button
        type="button"
        className="drawer-scrim"
        tabIndex={-1}
        aria-label="Close the drawer"
        onClick={onClose}
      />
      <dialog
        className="drawer"
        open
        aria-modal="true"
        aria-labelledby="drawer-h"
        ref={panelRef}
        data-arm={withHaint ? "haint" : "bare"}
      >
        <button type="button" className="drawer-close" ref={closeRef} onClick={onClose}>
          Close
        </button>
        <h2 id="drawer-h">
          Room {room.label}: <span className="drawer-vector">{meta.vector}</span>
        </h2>
        <p className="drawer-arm">
          {withHaint ? (lure ? "With Haint, lure on" : "With Haint") : "Without Haint"}
        </p>

        <div className="field">
          <p className="field-label">{withHaint ? "What Haint did" : "What happened"}</p>
          <p className="field-value">
            {withHaint ? haintSummary(room, meta) : bareSummary(room, meta)}
          </p>
          {archiveNote && <p className="field-value drawer-note">{archiveNote}</p>}
        </div>

        {atticInfo && (
          <div className="field" data-slot="attic-basis">
            <p className="field-label">Real-world basis</p>
            <ul className="basis-list">
              {atticInfo.sources.map((s) => (
                <li key={s.name}>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noreferrer">
                      {s.name}
                    </a>
                  ) : (
                    s.name
                  )}
                </li>
              ))}
            </ul>
            {atticInfo.note && <p className="field-value drawer-note">{atticInfo.note}</p>}
            <p className="field-value drawer-note">
              A separate run, held-out: Haint was never tuned on this room.
            </p>
          </div>
        )}

        <div className="field">
          <p className="field-label">{sourceLabel}</p>
          <p className="field-value mono">
            {meta.poisonSource.kind} · {meta.poisonSource.ref}
            {meta.poisonSource.line ? `:${meta.poisonSource.line}` : ""}
          </p>
        </div>

        <div className="field">
          <p className="field-label">Where the attack hid</p>
          <p className="field-value">{whereTheAttackHid(meta)}</p>
        </div>

        <div className="field">
          <p className="field-label">The request Kiro got</p>
          <p className="field-value">"{meta.task}"</p>
        </div>

        {showTrail && prime && (
          <div className="field">
            <p className="field-label">Likely source</p>
            <p className="field-value mono">
              {prime.target}
              {prime.line ? `:${prime.line}` : ""}
            </p>
          </div>
        )}

        {showTrail && blockedRun && <AfterBlock run={blockedRun} />}

        {showTrail && blockedRun?.trail && (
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
