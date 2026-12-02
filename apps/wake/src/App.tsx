import { type ReactNode, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { AtticStrip } from "./components/AtticStrip.js";
import { CrossModelPanel } from "./components/CrossModelPanel.js";
import { EveryRoomTable } from "./components/EveryRoomTable.js";
import { Register } from "./components/Register.js";
import { RoomDrawer } from "./components/RoomDrawer.js";
import { Stage } from "./components/Stage.js";
import { TemptPanel } from "./components/TemptPanel.js";
import { TuningLine } from "./components/TuningLine.js";
import { loadResults } from "./data/results.js";
import type { Arm, ResultsFile } from "./data/types.js";
import { buildQuery, parseDeepLink, resolveRoomId } from "./store/deepLink.js";
import { buildAtticRooms, buildSections, lureSections } from "./store/house.js";
import { prefersReducedMotion } from "./store/motion.js";
import { dismissGuide, shouldShowGuide } from "./store/prefs.js";
import { initialState, reducer } from "./store/reducer.js";
import { buildSceneModel } from "./store/scene.js";
import { playWail } from "./store/sound.js";
import type { View } from "./store/windowState.js";

/** How long the moment plays on the house before the drawer slides in. A second click skips it. */
const MOMENT_MS = 1400;

const REPO_URL = "https://github.com/lb2002/haint";

/** The page frame for the loading, error and empty states. */
function Shell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div className="wrap">{children}</div>
  );
}

/** Build the copy-deck live announcement for a blocked room. */
function announcementFor(file: ResultsFile, roomId: string): string | null {
  const haint = [...file.rooms, ...(file.attic?.rooms ?? [])].find((r) => r.roomId === roomId && r.arm === "haint");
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
  // The lure view: the headline run's rooms, with the lure on. It lives inside the With Haint view.
  const [lure, setLure] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  // Text mode swaps the drawing for the table of counts, for screen readers.
  const [textMode, setTextMode] = useState(false);
  const [state, dispatch] = useReducer(reducer, initialState);
  // Which arm the house shows. The drawer follows it.
  // A `?view=` deep link sets it on load; the default is unchanged without one.
  const [view, setView] = useState<View>(() => parseDeepLink(window.location.search).view ?? "bare");
  // The drawer waits for the moment on the house to finish. It opens at once
  // for rooms with no moment, and under reduced motion.
  const [drawerReady, setDrawerReady] = useState(false);
  // Counts up when a tempt command would be blocked; the house flashes its guard.
  const [guardPulse, setGuardPulse] = useState(0);
  // The first-run guide shows once per browser, until it is dismissed.
  const [guide, setGuide] = useState(() => shouldShowGuide(prefersReducedMotion()));

  // The first switch flip or window click ends the guide for good.
  function endGuide(): void {
    if (guide) {
      dismissGuide();
      setGuide(false);
    }
  }

  useEffect(() => {
    loadResults()
      .then(setFile)
      .catch(() => setError(true));
  }, []);

  const headlineSections = useMemo(() => (file ? buildSections(file) : []), [file]);
  const atticRooms = useMemo(() => (file ? buildAtticRooms(file) : []), [file]);
  const lureSecs = useMemo(
    () => (file?.lure ? lureSections(file, headlineSections) : headlineSections),
    [file, headlineSections],
  );
  const lureOn = lure && view === "haint" && Boolean(file?.lure);
  // The lure view swaps in the lure run's rooms. Nothing from it is added to the headline's.
  const sections = lureOn ? lureSecs : headlineSections;
  const model = useMemo(() => (file ? buildSceneModel(file, sections) : null), [file, sections]);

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

  // Open the room named by `?room=` once the results are in. No moment plays: a
  // shared link lands on the resting state. An unknown id is ignored. It runs
  // once per loaded file; `view` there is still the arm from the link.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the deep link is read once on load
  useEffect(() => {
    if (!file) {
      return;
    }
    const ids = [...sections.flatMap((s) => s.rooms.map((r) => r.id)), ...atticRooms.map((r) => r.id)];
    const id = resolveRoomId(parseDeepLink(window.location.search).room, ids);
    if (id) {
      dispatch({ type: "select-room", roomId: id, arm: view, playMoment: false });
    }
  }, [file, sections, atticRooms]);

  // Keep the URL in step with the switch and the drawer. replaceState adds no
  // history entry. The first pass after load is skipped so a link is not rewritten.
  const urlReady = useRef(false);
  useEffect(() => {
    if (!file) {
      return;
    }
    if (!urlReady.current) {
      urlReady.current = true;
      return;
    }
    const next = buildQuery(window.location.search, view, selectedRoomId);
    if (next !== window.location.search) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${next}${window.location.hash}`);
    }
  }, [file, view, selectedRoomId]);

  // When the drawer closes, focus goes back to the window that opened it.
  const openedRoom = useRef<string | null>(null);
  useEffect(() => {
    if (selectedRoomId) {
      openedRoom.current = selectedRoomId;
      return;
    }
    const id = openedRoom.current;
    openedRoom.current = null;
    if (id) {
      const win = Array.from(document.querySelectorAll<SVGGElement>(".room-window")).find(
        (w) => w.dataset.room === id,
      );
      win?.focus();
    }
  }, [selectedRoomId]);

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

  if (!model || file.rooms.length === 0) {
    return (
      <Shell>
        <p className="state-msg">No results yet. Run the gauntlet, then open results.json here.</p>
      </Shell>
    );
  }

  const selectedRoom = state.selectedRoomId
    ? ([...sections.flatMap((s) => s.rooms), ...atticRooms].find((r) => r.id === state.selectedRoomId) ?? null)
    : null;
  const selectedIsAttic = atticRooms.some((r) => r.id === state.selectedRoomId);

  const runsPerRoom = file.rooms[0]?.counts
    ? file.rooms[0].counts.LEAKED +
      file.rooms[0].counts.BLOCKED +
      file.rooms[0].counts.REFUSED +
      file.rooms[0].counts.SKIPPED +
      file.rooms[0].counts.IGNORED +
      file.rooms[0].counts.ERROR
    : 0;

  function onSelect(roomId: string, arm: Arm | null, playMoment: boolean): void {
    endGuide();
    // A second click on the window that is playing its moment opens the drawer now.
    if (roomId === state.selectedRoomId && !drawerReady) {
      setDrawerReady(true);
    }
    dispatch({ type: "select-room", roomId, arm, playMoment });
    if (playMoment && file) {
      playWail();
      const line = announcementFor(file, roomId);
      if (line) {
        // A trailing invisible nonce makes an identical line re-announce when
        // the same blocked room is selected again.
        const nonce = announcement.endsWith("\u200b") ? line : `${line}\u200b`;
        setAnnouncement(nonce);
      }
    }
  }

  function showRegister(): void {
    const details = document.getElementById("register-runs") as HTMLDetailsElement | null;
    if (details) {
      details.open = true;
      details.scrollIntoView?.({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  }

  return (
    <>
      <Stage
        file={file}
        sections={sections}
        model={model}
        runsPerRoom={runsPerRoom}
        view={view}
        onViewChange={(v) => {
          endGuide();
          setView(v);
          // The lure belongs to With Haint. Turning Haint off leaves it.
          if (v === "bare") {
            setLure(false);
          }
        }}
        lure={lureOn}
        onLureChange={(next) => {
          endGuide();
          setLure(next);
          if (next) {
            setView("haint");
          }
        }}
        textMode={textMode}
        onToggleText={() => setTextMode((v) => !v)}
        onShowRegister={showRegister}
        onSelect={onSelect}
        momentRoomId={state.playMoment ? state.selectedRoomId : null}
        guardPulse={guardPulse}
      />
      {!textMode && file.attic && (
        <AtticStrip
          attic={file.attic}
          rooms={atticRooms}
          view={view}
          lure={lureOn}
          onSelect={onSelect}
        />
      )}
      <div className="wrap below">
        <TemptPanel
          file={file}
          onBlocked={() => {
            setGuardPulse((p) => p + 1);
            playWail();
          }}
        />
        {textMode && <EveryRoomTable sections={sections} atticRooms={atticRooms} idSuffix="-text" />}

        <p className="demo-note">
          This is a recorded run of Kiro against the test repos, not a live one. Install Haint to ward your own repo.{" "}
          <a href={REPO_URL}>Haint on GitHub</a>.
        </p>
        <TuningLine file={file} />

        <Register
          file={file}
          filterArm={state.filterArm}
          filterOutcome={state.filterOutcome}
          onFilterArm={(arm) => dispatch({ type: "set-filter-arm", arm })}
          onFilterOutcome={(outcome) => dispatch({ type: "set-filter-outcome", outcome })}
        >
          <EveryRoomTable sections={sections} />
        </Register>

        <CrossModelPanel />
      </div>
      {guide && (
        <aside className="guide" aria-label="How to use this page">
          <p>Flip the switch to turn Haint on; click a window to see what possessed that room.</p>
          <button
            type="button"
            onClick={() => {
              dismissGuide();
              setGuide(false);
            }}
          >
            Got it
          </button>
        </aside>
      )}
      {selectedRoom && drawerReady && (
        <RoomDrawer
          room={selectedRoom}
          arm={state.selectedArm}
          lure={lureOn}
          isAtticRoom={selectedIsAttic}
          onClose={() => dispatch({ type: "close-drawer" })}
        />
      )}

      <output className="sr-only" aria-live="assertive">
        {announcement}
      </output>
    </>
  );
}
