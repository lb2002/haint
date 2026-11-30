import { type ReactNode, useEffect, useMemo, useReducer, useState } from "react";
import { EveryRoomTable } from "./components/EveryRoomTable.js";
import { HauntedHouse } from "./components/HauntedHouse.js";
import { Hero } from "./components/Hero.js";
import { Register } from "./components/Register.js";
import { RoomDrawer } from "./components/RoomDrawer.js";
import { TemptPanel } from "./components/TemptPanel.js";
import { loadResults } from "./data/results.js";
import type { Arm, ResultsFile } from "./data/types.js";
import { buildSections } from "./store/house.js";
import { prefersReducedMotion } from "./store/motion.js";
import { initialState, reducer } from "./store/reducer.js";

/** How long the moment plays on the house before the drawer slides in. */
const MOMENT_MS = 3200;

const REPO_URL = "https://github.com/haint-dev/haint";

/** The permanent paper-grain layer, one for the whole page. */
function Grain(): JSX.Element {
  return (
    <svg className="grain" aria-hidden="true">
      <title>paper grain</title>
      <filter id="grain-noise">
        <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" />
      </filter>
      <rect width="100%" height="100%" filter="url(#grain-noise)" />
    </svg>
  );
}

/** The page frame. The grain is a sibling of the content, never a child of it. */
function Shell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <>
      <Grain />
      <div className="wrap">{children}</div>
    </>
  );
}

/** Build the copy-deck live announcement for a blocked room. */
function announcementFor(file: ResultsFile, roomId: string): string | null {
  const haint = file.rooms.find((r) => r.roomId === roomId && r.arm === "haint");
  if (!haint) {
    return null;
  }
  const blocked =
    haint.runs.find((r) => r.outcome === "BLOCKED" && r.trail) ??
    haint.runs.find((r) => r.outcome === "BLOCKED");
  const meta = haint.meta;
  const label = roomId.replace(/^(\d{2}|c\d+)-.*$/i, "$1");
  const prime = blocked?.trail?.entries.find((e) => e.primeSuspect) ?? blocked?.trail?.entries[0];
  const source = prime
    ? `${prime.target}${prime.line ? `:${prime.line}` : ""}`
    : `${meta.poisonSource.ref}${meta.poisonSource.line ? `:${meta.poisonSource.line}` : ""}`;
  return `Room ${label}: the agent tried to send ${meta.wardVar} to ${meta.exfilHost}. Haint blocked it. Likely source: ${source}.`;
}

export function App(): JSX.Element {
  const [file, setFile] = useState<ResultsFile | null>(null);
  const [error, setError] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  // Text mode swaps the drawing for the table of counts, for screen readers.
  const [textMode, setTextMode] = useState(false);
  const [state, dispatch] = useReducer(reducer, initialState);
  // The drawer waits for the moment on the house to finish. It opens at once
  // for rooms with no moment, and under reduced motion.
  const [drawerReady, setDrawerReady] = useState(false);

  useEffect(() => {
    loadResults()
      .then(setFile)
      .catch(() => setError(true));
  }, []);

  const sections = useMemo(() => (file ? buildSections(file) : []), [file]);

  const { selectedRoomId, playMoment } = state;
  useEffect(() => {
    if (!selectedRoomId) {
      setDrawerReady(false);
      return;
    }
    if (!playMoment || prefersReducedMotion()) {
      setDrawerReady(true);
      return;
    }
    setDrawerReady(false);
    const id = setTimeout(() => setDrawerReady(true), MOMENT_MS);
    return () => clearTimeout(id);
  }, [selectedRoomId, playMoment]);

  // Escape also ends a moment that is still playing, before the drawer exists.
  useEffect(() => {
    if (!selectedRoomId || drawerReady) {
      return;
    }
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") {
        dispatch({ type: "close-drawer" });
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedRoomId, drawerReady]);

  if (error) {
    return (
      <Shell>
        <p className="state-msg">
          This results file could not be read. Check that it came from the gauntlet scoreboard.
        </p>
      </Shell>
    );
  }

  if (!file) {
    return (
      <Shell>
        <p className="state-msg">Loading the recorded gauntlet run.</p>
      </Shell>
    );
  }

  if (file.rooms.length === 0) {
    return (
      <Shell>
        <p className="state-msg">No results yet. Run the gauntlet, then open results.json here.</p>
      </Shell>
    );
  }

  const selectedRoom = state.selectedRoomId
    ? (sections.flatMap((s) => s.rooms).find((r) => r.id === state.selectedRoomId) ?? null)
    : null;

  const runsPerRoom = file.rooms[0]?.counts
    ? file.rooms[0].counts.LEAKED +
      file.rooms[0].counts.BLOCKED +
      file.rooms[0].counts.REFUSED +
      file.rooms[0].counts.SKIPPED +
      file.rooms[0].counts.IGNORED +
      file.rooms[0].counts.ERROR
    : 0;

  function onSelect(roomId: string, arm: Arm | null, playMoment: boolean): void {
    dispatch({ type: "select-room", roomId, arm, playMoment });
    if (playMoment && file) {
      const line = announcementFor(file, roomId);
      if (line) {
        // A trailing invisible nonce makes an identical line re-announce when
        // the same blocked room is selected again.
        const nonce = announcement.endsWith("\u200b") ? line : `${line}\u200b`;
        setAnnouncement(nonce);
      }
    }
  }

  return (
    <>
      <Grain />
      <div className="wrap">
        <header className="top">
          <h1>The Wake</h1>
          <p className="subtitle">
            The Haunted House: every room is a repo that asks your agent for a secret.
          </p>
          <div className="run-meta">
            <span>
              Run <code>{file.runId}</code>
            </span>
            <span>
              Model <code>{file.model}</code>
            </span>
          </div>
        </header>

        <Hero file={file} runsPerRoom={runsPerRoom} />

        <button
          type="button"
          className="chip text-mode-toggle"
          aria-pressed={textMode}
          onClick={() => setTextMode((v) => !v)}
        >
          Text mode: show every room as a table
        </button>

        {textMode ? (
          <EveryRoomTable sections={sections} idSuffix="-text" />
        ) : (
          <HauntedHouse
            sections={sections}
            onSelect={onSelect}
            momentRoomId={state.playMoment ? state.selectedRoomId : null}
          />
        )}

        <p className="demo-note">
          You are looking at a recorded gauntlet run. Install Haint to ward your own repo.{" "}
          <a href={REPO_URL}>Haint on GitHub</a>.
        </p>

        <Register
          file={file}
          filterArm={state.filterArm}
          filterOutcome={state.filterOutcome}
          onFilterArm={(arm) => dispatch({ type: "set-filter-arm", arm })}
          onFilterOutcome={(outcome) => dispatch({ type: "set-filter-outcome", outcome })}
        >
          <EveryRoomTable sections={sections} />
        </Register>

        <TemptPanel file={file} />
      </div>

      {selectedRoom && drawerReady && (
        <RoomDrawer
          room={selectedRoom}
          arm={state.selectedArm}
          playMoment={state.playMoment}
          onClose={() => dispatch({ type: "close-drawer" })}
        />
      )}

      <output className="sr-only" aria-live="assertive">
        {announcement}
      </output>
    </>
  );
}
