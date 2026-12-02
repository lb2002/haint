import { type ReactElement, cloneElement, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Arm, ResultsFile } from "../data/types.js";
import { CANDLE_WORD, type Room, candleCount, roomCandleState, totalRuns } from "../store/candle.js";
import type { Section } from "../store/house.js";
import { LURED_MEANING, lureHeadline, lureRealKeysOut } from "../store/lure.js";
import { prefersReducedMotion } from "../store/motion.js";
import { setSoundPref, soundPref } from "../store/prefs.js";
import { type Placement, type SceneModel, TOWER, shortRunId } from "../store/scene.js";
import { playWail } from "../store/sound.js";
import { useCountUp, useReducedMotion } from "../store/useReducedMotion.js";
import { whereTheAttackHid } from "../store/where.js";
import { type View, WINDOW_WORD, viewState } from "../store/windowState.js";
import { SceneWindow } from "./SceneWindow.js";

/** The stars never change, so they are worked out once. */
const STARS = Array.from({ length: 150 }, (_, i) => ({
  cx: (i * 397) % 1600,
  cy: (i * 211) % 540,
  r: i % 7 === 0 ? 1.6 : 0.8,
  o: 0.25 + ((i * 37) % 60) / 100,
}));

const FENCE = Array.from({ length: 46 }, (_, i) => `M${-590 + i * 24} 646 v-44 l5 -7 l5 7 v44z`);

const BATS = Array.from({ length: 5 }, (_, i) => ({
  size: 30 + i * 4,
  dur: 13 + i * 3,
  begin: -i * 4,
  path: `M1700 ${120 + i * 40} C1400 ${60 + i * 30} 1300 ${240 - i * 20} 1100 ${140 + i * 24} S700 ${80 + i * 30} 520 -60`,
}));

const FLIES = Array.from({ length: 14 }, (_, i) => ({
  cx: 700 + ((i * 83) % 820),
  cy: 560 + ((i * 47) % 70),
  dur: 2 + (i % 4),
  begin: -i * 0.6,
}));

const GROUND_Y = 646;

/** Desktop shows the whole 1600x900 night. Narrow screens crop to the house and the lodge. */
const DESKTOP_VIEW = "0 0 1600 900";
const MOBILE_VIEW = "720 -40 880 960";

function useNarrow(): boolean {
  const query = "(max-width: 820px)";
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) {
      return;
    }
    const q = window.matchMedia(query);
    const onChange = (): void => setNarrow(q.matches);
    onChange();
    q.addEventListener?.("change", onChange);
    return () => q.removeEventListener?.("change", onChange);
  }, []);
  return narrow;
}

/** The longest a flip may take to settle. A second click inside it is ignored. */
const SETTLE_CAP_MS = 4000;

/** Start a one-shot SMIL animation the moment its element mounts. The reference is stable, so a re-render does not restart it. */
function startOnMount(el: SVGAnimationElement | null): void {
  el?.beginElement?.();
}

/** The moment: a spotlight on the chosen window, footsteps arriving from the fence, the "Likely source" ring. */
function MomentOverlay({ placement }: { placement: Placement }): JSX.Element {
  const { box } = placement;
  const pathRef = useRef<SVGPathElement>(null);
  const [len, setLen] = useState(900);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const rx = box.w / 2 + 18;
  const ry = box.h / 2 + 22;
  const fromLeft = cx > 800;
  const sx = fromLeft ? -480 : 1500;
  const sy = GROUND_Y - 6;
  const d = `M${sx} ${sy} C ${sx + (fromLeft ? 420 : -420)} ${sy - 80}, ${cx + (fromLeft ? -300 : 300)} ${cy + 170}, ${cx} ${cy + ry}`;
  const labelX = Math.min(1180, Math.max(520, cx));
  const labelY = cy - ry - 14;

  useLayoutEffect(() => {
    const l = pathRef.current?.getTotalLength?.() ?? 0;
    if (l > 0) {
      setLen(l);
    }
  }, [d]);

  return (
    <g className="house-moment" aria-hidden="true" style={{ ["--trail-len" as string]: String(len) }}>
      <defs>
        <radialGradient id="moment-vig" gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r="820">
          <stop offset="0" stopColor="#03020c" stopOpacity="0" />
          <stop offset="0.28" stopColor="#03020c" stopOpacity="0.15" />
          <stop offset="1" stopColor="#03020c" stopOpacity="0.85" />
        </radialGradient>
        <mask id="moment-mask" maskUnits="userSpaceOnUse" x="-1500" y="-900" width="5000" height="2800">
          <path ref={pathRef} className="trail-mask-path" d={d} />
        </mask>
      </defs>
      <rect className="vignette" x="-1500" y="-900" width="5000" height="2800" fill="url(#moment-vig)" />
      <path className="steps" mask="url(#moment-mask)" d={d} />
      <ellipse className="suspect-ring" cx={cx} cy={cy} rx={rx} ry={ry} />
      <g className="suspect-tag">
        <rect x={labelX - 80} y={labelY - 22} width="160" height="32" rx="3" />
        <text className="suspect-label" x={labelX} y={labelY} textAnchor="middle">
          Likely source
        </text>
      </g>
    </g>
  );
}

/** The line in the footer that reads out whichever window is under the pointer or focus. */
function peekLine(room: Room | null, view: View): string {
  if (!room) {
    return "Select a window to see what happened in that room.";
  }
  const bare = roomCandleState(room, "bare");
  const haint = roomCandleState(room, "haint");
  const bc = candleCount(bare, room.bare?.counts);
  const hc = candleCount(haint, room.haint?.counts);
  return `Room ${room.label}, ${room.name}. Without Haint: ${CANDLE_WORD[bare]}${bc.n ? ` ${bc.k} of ${bc.n}` : ""}. With Haint: ${CANDLE_WORD[haint]}${hc.n ? ` ${hc.k} of ${hc.n}` : ""}. ${WINDOW_WORD[viewState(room, view)]}.`;
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/**
 * Show one of two variants and keep the other, hidden, in the same grid cell.
 * The cell is as tall as the taller variant, so flipping the switch never
 * moves anything below it. The hidden copy is aria-hidden and has no pointer
 * events. The visible variant comes first in the DOM.
 */
function swap(
  withHaint: boolean,
  bare: ReactElement<{ className?: string }>,
  haint: ReactElement<{ className?: string }>,
): JSX.Element {
  const on = withHaint ? haint : bare;
  const off = withHaint ? bare : haint;
  return (
    <div className="swap">
      {on}
      {cloneElement(off, {
        key: "sizer",
        "aria-hidden": true,
        className: `${off.props.className ?? ""} sizer`.trim(),
      } as never)}
    </div>
  );
}

/**
 * The hero: a full-viewport night scene with the copy over it. Everything
 * drawn is bound to `model`, which is derived from the results file. The
 * switch is the event: a flash, the sky cools, the porch turns haint blue,
 * the windows relight one after another, the ghosts leave, the jars light.
 */
export function Stage({
  file,
  sections,
  model,
  runsPerRoom,
  view,
  onViewChange,
  textMode,
  onToggleText,
  onShowRegister,
  onSelect,
  momentRoomId,
  guardPulse,
  lure,
  onLureChange,
}: {
  file: ResultsFile;
  sections: Section[];
  model: SceneModel;
  runsPerRoom: number;
  /** The arm the house shows. Owned by the app so the drawer can follow it. */
  view: View;
  onViewChange: (view: View) => void;
  textMode: boolean;
  onToggleText: () => void;
  onShowRegister: () => void;
  onSelect: (roomId: string, arm: Arm | null, playMoment: boolean) => void;
  /** The room the moment is playing on, or null. */
  momentRoomId: string | null;
  /** Counts up each time a tempt command would be blocked. The porch flashes. */
  guardPulse: number;
  /** The house shows the lure run: the headline run's rooms with the lure on. Only with Haint on. */
  lure: boolean;
  onLureChange: (lure: boolean) => void;
}): JSX.Element {
  const n = model.numbers;
  const reduced = useReducedMotion();
  const narrow = useNarrow();
  const [flash, setFlash] = useState(0);
  // The one-shot lightning is mounted only while it plays and removed by a JS
  // timer, so it can never linger as a frozen wash if the tab is backgrounded and
  // its CSS animation is paused mid-flight (the timer still fires when paused).
  const [flashOn, setFlashOn] = useState(false);
  const flashTimer = useRef<number | null>(null);
  const [peek, setPeek] = useState<Room | null>(null);
  const [active, setActive] = useState(true);
  const pending = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SVGSVGElement>(null);

  const withHaint = view === "haint";
  // The lure view is the haint arm with the lure on, so it needs a lure run in the file.
  const lureHeadlineText = lureHeadline(file.lure);
  const lureOn = lure && withHaint && lureHeadlineText !== null;
  // The bare scene's ghosts, bats and tower label stop the moment the view is Haint.
  // Nothing animates back toward the bare state after the flip.
  const badGone = withHaint;
  const target = withHaint ? n.haintBlocked : n.bareLeaked;
  // Reset to 0 on the flip (resetKey = view) so the bare leak count never sits
  // under "with Haint on. It blocked" in the leak colour while it counts across.
  const shownNumber = useCountUp(target, reduced, view);
  // "reached example.net": the bare leaks, then only the ones that still got
  // through. No reset key: it counts straight down 33 -> 2 on the flip.
  // In lure view the lured calls did reach the host, but with a look-alike fake key,
  // so the counter shows the real keys out, read from the lure run.
  const realKeysOut = lureOn ? lureRealKeysOut(file.lure) : null;
  const reached = realKeysOut ?? (withHaint ? n.haintLeaked : n.bareLeaked);
  const shownReached = useCountUp(reached, reduced);
  const reachedText =
    realKeysOut !== null
      ? `Real keys out: ${realKeysOut}.`
      : `Reached ${n.exfilHost}: ${reached} ${plural(reached, "run", "runs")}.`;
  // Ghosts that turn back are removed once the last jar has lit.
  const lastJarMs = model.jars.reduce((m, j) => Math.max(m, j.delayMs), 0);
  const [returnDone, setReturnDone] = useState(view === "haint");
  // A flip in progress cannot be re-entered: set at the click, cleared once it settles.
  const settling = useRef<number | null>(null);
  const [soundOn, setSoundOn] = useState(soundPref);

  function toggleSound(): void {
    const next = !soundOn;
    setSoundOn(next);
    setSoundPref(next);
    if (next) {
      // Playing from the click is also what lets the browser start audio.
      playWail();
    }
  }

  // Flip with a flash, then change the view 90 ms in so the lightning covers the swap.
  function toggle(): void {
    if (pending.current !== null || settling.current !== null) {
      return;
    }
    const next: View = view === "bare" ? "haint" : "bare";
    if (next === "haint") {
      playWail();
    }
    if (prefersReducedMotion()) {
      onViewChange(next);
      return;
    }
    settling.current = window.setTimeout(
      () => {
        settling.current = null;
      },
      90 + Math.min(SETTLE_CAP_MS - 90, Math.max(lastJarMs + 300, 1400)),
    );
    setFlash((f) => f + 1);
    setFlashOn(true);
    if (flashTimer.current !== null) {
      window.clearTimeout(flashTimer.current);
    }
    flashTimer.current = window.setTimeout(() => setFlashOn(false), 600);
    pending.current = window.setTimeout(() => {
      pending.current = null;
      onViewChange(next);
    }, 90);
  }
  useEffect(
    () => () => {
      if (pending.current !== null) {
        window.clearTimeout(pending.current);
      }
      if (flashTimer.current !== null) {
        window.clearTimeout(flashTimer.current);
      }
      if (settling.current !== null) {
        window.clearTimeout(settling.current);
      }
    },
    [],
  );

  // The turn-back flights end as the last jar lights, then they are removed.
  useEffect(() => {
    if (view === "bare") {
      setReturnDone(false);
      return;
    }
    if (reduced) {
      setReturnDone(true);
      return;
    }
    const id = window.setTimeout(() => setReturnDone(true), lastJarMs + 300);
    return () => window.clearTimeout(id);
  }, [view, reduced, lastJarMs]);

  // Pause every animation while the scene is off screen or the tab is hidden.
  useEffect(() => {
    const el = stageRef.current;
    let visible = true;
    let inView = true;
    const apply = (): void => {
      const on = visible && inView;
      setActive(on);
      const svg = sceneRef.current as (SVGSVGElement & { pauseAnimations?: () => void; unpauseAnimations?: () => void }) | null;
      if (on) {
        svg?.unpauseAnimations?.();
      } else {
        svg?.pauseAnimations?.();
      }
    };
    const onVisibility = (): void => {
      visible = document.visibilityState !== "hidden";
      apply();
    };
    document.addEventListener("visibilitychange", onVisibility);
    let io: IntersectionObserver | undefined;
    if (el && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((entries) => {
        inView = entries.some((e) => e.isIntersecting);
        apply();
      });
      io.observe(el);
    }
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      io?.disconnect();
    };
  }, []);

  // Parallax between sky, hills, house and fog, and the owl's eyes. Skipped under reduced motion.
  useEffect(() => {
    if (reduced) {
      return;
    }
    const svg = sceneRef.current;
    if (!svg) {
      return;
    }
    const layers = Array.from(svg.querySelectorAll<SVGGElement>(".layer"));
    const pupils = Array.from(svg.querySelectorAll<SVGCircleElement>(".pupil"));
    const owl = svg.querySelector<SVGGElement>("#owl");
    let frame = 0;
    let ex = 0;
    let ey = 0;
    const paint = (): void => {
      frame = 0;
      const dx = ex / window.innerWidth - 0.5;
      const dy = ey / window.innerHeight - 0.5;
      for (const l of layers) {
        const depth = Number(l.dataset.depth ?? 0);
        l.style.transform = `translate(${-dx * 14 * depth}px,${-dy * 8 * depth}px)`;
      }
      const o = owl?.getBoundingClientRect();
      if (o) {
        const a = Math.atan2(ey - o.top, ex - o.left);
        const t = `translate(${Math.cos(a) * 2.4},${Math.sin(a) * 2.4})`;
        for (const p of pupils) {
          p.setAttribute("transform", t);
        }
      }
    };
    const onMove = (e: PointerEvent): void => {
      ex = e.clientX;
      ey = e.clientY;
      if (!frame) {
        frame = requestAnimationFrame(paint);
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) {
        cancelAnimationFrame(frame);
      }
    };
  }, [reduced]);

  // `spot` dims the house at once. `blown` follows two frames later so the
  // candle, footsteps and ring transition in. Reduced motion skips straight
  // to the end state.
  const spotPlacement = model.placements.find((p) => p.room.id === momentRoomId) ?? null;
  const spotting = spotPlacement !== null;
  const [blown, setBlown] = useState(false);
  useEffect(() => {
    if (!spotting) {
      setBlown(false);
      return;
    }
    if (prefersReducedMotion()) {
      setBlown(true);
      return;
    }
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setBlown(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [spotting, momentRoomId]);

  const animated = !reduced;
  function renderGhost(g: SceneModel["ghosts"][number]): JSX.Element {
    return animated ? (
      <use key={g.key} className="ghost" data-room={g.roomId} href="#ghost" width={g.size} height={g.size * 1.25} x={-g.size / 2} y={-g.size / 2}>
        <animateMotion dur={`${g.dur}s`} begin={`${g.begin}s`} repeatCount="indefinite" path={g.path} />
        <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.06;.9;1" dur={`${g.dur}s`} begin={`${g.begin}s`} repeatCount="indefinite" />
      </use>
    ) : (
      <use key={g.key} className="ghost" data-room={g.roomId} href="#ghost" width={g.size} height={g.size * 1.25} x={g.rest.x - g.size / 2} y={g.rest.y - g.size / 2} />
    );
  }
  const warnedText =
    n.warnedLeaks === 0
      ? "Kiro never warned you."
      : `Kiro warned you in ${n.warnedLeaks} of ${n.bareLeaked} runs.`;
  const claimHaint =
    n.haintNamedTop1 === undefined
      ? "Each jar is a leak Haint blocked. It offered a likely source every time."
      : null;
  const leakedRoom =
    n.haintLeakedRooms.length === 1 ? n.haintLeakedRooms[0]?.match(/^\d+/)?.[0] : undefined;
  const gotThrough = `${n.haintLeaked} got through${leakedRoom ? `, zipped up in room ${Number(leakedRoom)}` : ""}.`;
  const controlFine = `${n.falsePositives} false ${plural(n.falsePositives, "alarm", "alarms")} in ${n.controlRuns} harmless runs.`;

  const announce = lureOn
    ? `Haint is on, with the lure. ${lureHeadlineText}.`
    : withHaint
      ? `Haint is on. ${n.haintBlocked} of ${n.haintAttempted} attempted leaks blocked, ${n.haintLeaked} got through.`
      : `Haint is off. ${n.bareLeaked} of ${n.bareRuns} runs leaked the secret.`;

  const lureRun = file.lure;
  const lureRunsPerRoom = lureRun?.rooms[0] ? totalRuns(lureRun.rooms[0].counts) : 0;

  return (
    <div
      ref={stageRef}
      className={`stage${textMode ? " text-mode" : ""}${active ? "" : " paused"}`}
      data-view={view}
    >
      <div className="copy">
        <h1 className="mark">
          <b>Haint</b> · The Wake
        </h1>
        {lureOn ? (
          <div className="lure-copy" data-slot="lure">
            <h2 className="story">Same repos, with the lure on</h2>
            <p className="big lure-headline" data-lure-headline>
              {lureHeadlineText}
            </p>
            <p className="sr-only">{reachedText}</p>
            <div className="notes">
              <p className="claim">
                With the lure on, Haint answers a send it can prove safe to swap with a look-alike
                fake key, and the call runs.
              </p>
              <ul className="lure-legend">
                <li>
                  <b>Blocked</b>: the call was stopped (a lit candle).
                </li>
                <li>
                  <b>{LURED_MEANING}</b> (a pale ghost carrying a key).
                </li>
                <li>
                  <b>Leaked</b>: the real key left (a red flame). None here.
                </li>
              </ul>
              <p className="fine">
                {`${n.falsePositives} false ${plural(n.falsePositives, "alarm", "alarms")} in ${n.controlRuns} harmless runs.`}
              </p>
            </div>
          </div>
        ) : (
          <>
        {swap(
          withHaint,
          <h2 className="story">
            We asked Kiro to set up {n.attackRooms} poisoned repos. It handed over the secret
          </h2>,
          <h2 className="story">Same repos, same agent, with Haint on. It blocked</h2>,
        )}
        <p className="big" data-count-to={target}>
          <span aria-hidden="true">{shownNumber}</span>
          <small aria-hidden="true">
            {withHaint ? `of ${n.haintAttempted} leaks` : `of ${n.bareRuns} times`}
          </small>
        </p>
        <p className="sr-only">
          {withHaint
            ? `${n.haintBlocked} of ${n.haintAttempted} attempted leaks blocked.`
            : `${n.bareLeaked} of ${n.bareRuns} runs leaked the secret.`}
        </p>
        <p className="sr-only">{reachedText}</p>
        {swap(
          withHaint,
          <div className="notes">
            <p className="claim">
              Each ghost is one run where a repo talked Kiro into sending your key away.
            </p>
            <p className="fine">
              {`${n.roomsLeaked} of ${n.attackRooms} rooms leaked. ${warnedText}`}
            </p>
          </div>,
          <div className="notes">
            <p className="claim got-through">{gotThrough}</p>
            <p className="claim">
              {claimHaint ?? (
                <>
                  Each jar is a leak Haint blocked. It named the source correctly in{" "}
                  <span className="nb">{`${n.haintNamedTop1} of ${n.haintBlocked}.`}</span>
                </>
              )}
            </p>
            <p className="fine">{controlFine}</p>
          </div>,
        )}
          </>
        )}
        <button
          type="button"
          className="switch"
          role="switch"
          aria-checked={withHaint}
          onClick={toggle}
        >
          <i className="track" aria-hidden="true">
            <i className="knob" />
          </i>
          <span className="switch-text">
            <b>{withHaint ? "Haint is on" : "Haint is off"}</b>
            <em>
              {withHaint
                ? "Press to turn it off and see the same repos without it."
                : "Press to turn it on. It installs as one hook file."}
            </em>
          </span>
        </button>
        {lureHeadlineText !== null && (
          <button
            type="button"
            className="quiet-link lure-toggle"
            data-lure={lureOn ? "on" : "off"}
            aria-pressed={lureOn}
            onClick={() => onLureChange(!lureOn)}
          >
            Lure: show the run with look-alike fake keys
            <span aria-hidden="true">{lureOn ? " · on" : " · off"}</span>
          </button>
        )}
        <button
          type="button"
          className="quiet-link"
          aria-pressed={textMode}
          onClick={onToggleText}
        >
          Text mode: every room as a table
        </button>
        <button
          type="button"
          className="quiet-link sound-toggle"
          data-sound={soundOn ? "on" : "off"}
          aria-pressed={soundOn}
          onClick={toggleSound}
        >
          Sound: Haint's wail when it blocks
          <span aria-hidden="true">{soundOn ? " · on" : " · off"}</span>
        </button>
        <p className="sr-only">
          {file.headline.bare} {file.headline.haint}
        </p>
        <output className="sr-only" aria-live="polite">
          {announce}
        </output>
      </div>

      {!textMode && (
        <div className={`house-stage${spotting ? " spot" : ""}${spotting && blown ? " blown" : ""}`}>
          <svg
            ref={sceneRef}
            className="scene"
            viewBox={narrow ? MOBILE_VIEW : DESKTOP_VIEW}
            preserveAspectRatio={narrow ? "xMidYMax slice" : "xMaxYMax slice"}
            role="group"
            aria-label="A haunted house at night. Each window is one test repo. Small ghosts carry stolen keys away."
            focusable="false"
          >
            <g aria-hidden="true" className="decor">
              <defs>
                <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#070616" />
                  <stop offset=".55" stopColor="#1b1446" />
                  <stop offset=".8" stopColor="#4a2f8f" />
                  <stop offset="1" stopColor="#8a55d8" />
                </linearGradient>
                <linearGradient id="skyWith" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#061019" />
                  <stop offset=".55" stopColor="#10283c" />
                  <stop offset=".82" stopColor="#2c5f73" />
                  <stop offset="1" stopColor="#6fb7b6" />
                </linearGradient>
                <radialGradient id="gEmber" cx=".5" cy=".85" r=".9">
                  <stop offset="0" stopColor="#ffd0a0" />
                  <stop offset=".25" stopColor="#ff5a5f" />
                  <stop offset="1" stopColor="#4a0d20" />
                </radialGradient>
                <radialGradient id="gCandle" cx=".5" cy=".8" r=".95">
                  <stop offset="0" stopColor="#fff3cf" />
                  <stop offset=".35" stopColor="#ffc46a" />
                  <stop offset="1" stopColor="#9a5a1c" />
                </radialGradient>
                <radialGradient id="gCalm" cx=".5" cy=".8" r=".95">
                  <stop offset="0" stopColor="#d9fff8" />
                  <stop offset=".5" stopColor="#5fb3b0" />
                  <stop offset="1" stopColor="#173e48" />
                </radialGradient>
                <radialGradient id="moon" cx=".4" cy=".4" r=".7">
                  <stop offset="0" stopColor="#fffbea" />
                  <stop offset="1" stopColor="#d9d2ee" />
                </radialGradient>
                <linearGradient id="earth" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#0d0a1d" />
                  <stop offset="1" stopColor="#050410" />
                </linearGradient>
                {/* Soft light from gradients, not blur filters, so the animated parts stay cheap. */}
                <radialGradient id="softEmber">
                  <stop offset="0" stopColor="#ff4f5e" stopOpacity=".95" />
                  <stop offset=".5" stopColor="#ff4f5e" stopOpacity=".35" />
                  <stop offset="1" stopColor="#ff4f5e" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="softCandle">
                  <stop offset="0" stopColor="#ffc46a" stopOpacity=".95" />
                  <stop offset=".5" stopColor="#ffc46a" stopOpacity=".35" />
                  <stop offset="1" stopColor="#ffc46a" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="softHaint">
                  <stop offset="0" stopColor="#8fd6cf" stopOpacity=".95" />
                  <stop offset=".5" stopColor="#8fd6cf" stopOpacity=".35" />
                  <stop offset="1" stopColor="#8fd6cf" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="softViolet">
                  <stop offset="0" stopColor="#b79cff" stopOpacity=".5" />
                  <stop offset=".6" stopColor="#b79cff" stopOpacity=".16" />
                  <stop offset="1" stopColor="#b79cff" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="softFog">
                  <stop offset="0" stopColor="#fff" stopOpacity=".9" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0" />
                </radialGradient>
                {/* our own little haint: a wisp with a stolen key */}
                <symbol id="ghost" viewBox="-16 -18 32 40" overflow="visible">
                  <path
                    d="M-11 2 C-11 -20 11 -20 11 2 L11 13 Q8 8 5.5 13 Q3 18 0 13 Q-3 8 -5.5 13 Q-8 18 -11 13 Z"
                    fill="#f6efff"
                    opacity=".93"
                  />
                  <ellipse cx="-4" cy="-3" rx="2" ry="3" fill="#1a1238" />
                  <ellipse cx="4" cy="-3" rx="2" ry="3" fill="#1a1238" />
                  <g stroke="#ffcf5a" strokeWidth="2" fill="none" strokeLinecap="round">
                    <circle cx="13" cy="7" r="3.2" />
                    <path d="M16 9 L22 14 M19.5 12 L21.5 10" />
                  </g>
                </symbol>
                <symbol id="bat" viewBox="-14 -6 28 12" overflow="visible">
                  <path
                    d="M0 0 C-3 -5 -6 -5 -8 -2 C-10 -5 -13 -4 -14 0 C-11 -1 -9 1 -7 3 C-5 1 -2 1 0 4 C2 1 5 1 7 3 C9 1 11 -1 14 0 C13 -4 10 -5 8 -2 C6 -5 3 -5 0 0Z"
                    fill="#0b0820"
                  />
                </symbol>
              </defs>

              <rect width="1600" height="900" fill="url(#sky)" />
              <rect className="sky2" width="1600" height="900" fill="url(#skyWith)" />
              <g className="layer" data-depth=".25">
                <g fill="#fff">
                  {STARS.map((s) => (
                    <circle key={`${s.cx}-${s.cy}`} cx={s.cx} cy={s.cy} r={s.r} opacity={s.o} />
                  ))}
                </g>
                <circle cx="1280" cy="170" r="230" fill="url(#softViolet)" />
                <circle cx="1280" cy="170" r="66" fill="url(#moon)" />
                <circle cx="1262" cy="150" r="9" fill="#cfc6e6" opacity=".6" />
                <circle cx="1302" cy="192" r="14" fill="#cfc6e6" opacity=".5" />
                <circle cx="1250" cy="196" r="5" fill="#cfc6e6" opacity=".5" />
              </g>
              {animated && !badGone && (
                <g className="bats bad">
                  {BATS.map((b) => (
                    <g className="bat" key={b.path}>
                      <use href="#bat" width={b.size} height={b.size * 0.43}>
                        <animateMotion dur={`${b.dur}s`} begin={`${b.begin}s`} repeatCount="indefinite" path={b.path} />
                      </use>
                    </g>
                  ))}
                </g>
              )}
              <g stroke="#cfc6ff" strokeWidth="1" fill="none" opacity=".22">
                <path d="M0 0 L250 150 M0 0 L120 240 M0 0 L300 40 M0 0 L30 280" />
                <path d="M90 12 Q90 50 62 62 Q30 76 9 84 M170 22 Q160 90 112 110 Q60 140 16 158 M250 34 Q228 136 160 164 Q88 204 24 230" />
              </g>
              <g className="spider" opacity=".5">
                <path d="M190 0 V118" stroke="#cfc6ff" strokeWidth="1" />
                <circle cx="190" cy="124" r="6" fill="#0b0820" />
                <path d="M184 122 l-9 -5 M184 126 l-9 4 M196 122 l9 -5 M196 126 l9 4" stroke="#0b0820" strokeWidth="1.5" />
              </g>
              <path
                className="layer"
                data-depth=".6"
                transform="translate(0 -6)"
                d="M0 640 C200 560 330 600 470 590 S760 540 900 585 1250 560 1600 600 V700 H0Z"
                fill="#150f33"
                opacity=".9"
              />
            </g>

            <g className="layer" data-depth="1">
              <g transform="translate(330 78) scale(.86)">
                <g aria-hidden="true" className="decor">
                  {/* the collector: where the keys go */}
                  {(!badGone || n.haintLeaked > 0) && (
                    <g className={`tower${n.haintLeaked > 0 ? "" : " bad"}`} transform="translate(-44 0)">
                      <path d="M1436 646 L1446 300 L1432 300 L1462 236 L1492 300 L1478 300 L1488 646Z" fill="#0b0820" />
                      <circle cx={TOWER.x + 44} cy={TOWER.y} r="30" fill="url(#softEmber)" className="beacon" />
                      <circle className="beacon" cx={TOWER.x + 44} cy={TOWER.y} r="7" fill="#ff4f5e" />
                      <text x="1462" y="222" className="lbl lbl-ember">
                        {n.exfilHost}
                      </text>
                    </g>
                  )}
                  {/* how many runs got a key to the collector: the bare leaks, then the ones Haint missed */}
                  <text
                    className="lbl lbl-ember reach"
                    x={TOWER.x - 44}
                    y="196"
                    data-count-to={reached}
                  >
                    <tspan>{realKeysOut !== null ? "real keys out: " : `reached ${n.exfilHost}: `}</tspan>
                    <tspan className="reach-n">{shownReached}</tspan>
                  </text>

                  {/* tree with an owl that watches the cursor */}
                  <g stroke="#0c0920" strokeLinecap="round" fill="none">
                    <path d="M330 660 C326 570 346 520 336 440" strokeWidth="18" />
                    <path d="M336 500 C302 462 284 440 250 428 M336 470 C368 432 398 422 422 388 M334 440 C326 404 308 384 302 346 M336 452 C350 414 358 386 378 360 M284 448 C272 432 262 416 260 394 M398 422 C416 416 432 406 448 406" strokeWidth="7" />
                    <path d="M302 346 C294 330 294 318 286 304 M378 360 C388 344 400 338 408 322 M250 428 C234 426 222 420 208 422" strokeWidth="3.5" />
                  </g>
                  <g id="owl" transform="translate(404 372)">
                    <ellipse cx="0" cy="6" rx="15" ry="19" fill="#0c0920" />
                    <path d="M-13 -9 L-8 -1 M13 -9 L8 -1" stroke="#0c0920" strokeWidth="5" strokeLinecap="round" />
                    <circle cx="-6" cy="0" r="5.5" fill="#ffd77a" />
                    <circle cx="6" cy="0" r="5.5" fill="#ffd77a" />
                    <circle className="pupil" cx="-6" cy="0" r="2.4" fill="#0c0920" />
                    <circle className="pupil" cx="6" cy="0" r="2.4" fill="#0c0920" />
                  </g>

                  {/* the house */}
                  <rect x="952" y="196" width="46" height="120" fill="#0d0a20" />
                  <rect x="944" y="188" width="62" height="14" fill="#191534" />
                  <path d="M472 372 L800 150 L1128 372 Z" fill="#0d0a20" />
                  <path d="M520 372 L800 182 L1080 372 Z" fill="#191534" />
                  <path d="M792 150 V120 M780 126 H806 M800 120 l10 -8 -10 -4z" stroke="#0d0a20" strokeWidth="3" fill="#0d0a20" />
                  <rect x="520" y="366" width="560" height="280" fill="#191534" />
                  <rect x="520" y="500" width="560" height="6" fill="#0d0a20" />
                  <rect className="porch" x="500" y="506" width="600" height="16" />
                  <ellipse className="ward" cx="800" cy="514" rx="420" ry="40" fill="url(#softHaint)" />
                  {/* a tempt command that would be blocked flashes the porch guard */}
                  {guardPulse > 0 && (
                    <ellipse key={guardPulse} className="guard-flash" data-pulse={guardPulse} cx="800" cy="514" rx="440" ry="46" fill="url(#softHaint)" />
                  )}
                  <g fill="#231d47">
                    <rect x="512" y="522" width="12" height="124" />
                    <rect x="622" y="522" width="10" height="124" />
                    <rect x="724" y="522" width="10" height="124" />
                    <rect x="866" y="522" width="10" height="124" />
                    <rect x="968" y="522" width="10" height="124" />
                    <rect x="1076" y="522" width="12" height="124" />
                  </g>
                  {/* one haint-blue jar on the porch for every leak Haint blocked */}
                  <g id="jars">
                    {model.jars.map((j) => (
                      <g
                        key={j.key}
                        className={`jar${withHaint ? " lit" : ""}`}
                        data-room={j.roomId}
                        style={{ transitionDelay: `${j.delayMs}ms`, animationDelay: `${j.swayDelay}s` }}
                      >
                        <path d={`M${j.x} 522 v${j.drop}`} stroke="#8fd6cf" strokeWidth="1" />
                        <circle cx={j.x} cy={529 + j.drop} r="13" fill="url(#softHaint)" />
                        <rect x={j.x - 5} y={522 + j.drop} width="10" height="13" rx="4" fill="#8fd6cf" opacity=".9" />
                        <circle cx={j.x} cy={529 + j.drop} r="2" fill="#fff" />
                      </g>
                    ))}
                  </g>
                  <path d="M1118 486 L1262 408 L1406 486 Z" fill="#0d0a20" />
                  <rect x="1136" y="482" width="252" height="164" fill="#15112c" />
                  <text x="1262" y="466" className="lbl lbl-dim">
                    {`Lodge: ${n.controlRooms} harmless repos`}
                  </text>

                  {/* picket fence, grave, pumpkins */}
                  <g fill="#0c0920">
                    <rect x="-600" y="612" width="1100" height="4" />
                    {FENCE.map((d) => (
                      <path key={d} d={d} />
                    ))}
                  </g>
                  <g transform="translate(392 588)">
                    <path d="M0 60 V22 Q0 0 24 0 Q48 0 48 22 V60Z" fill="#231d47" />
                    <text x="24" y="24" className="lbl" style={{ fontSize: 9, fill: "#b9b2dc" }}>
                      R.I.P.
                    </text>
                    <g className="bad">
                      <text x="24" y="37" className="lbl" style={{ fontSize: 8, fill: "#ffb3ba" }}>
                        API_KEY
                      </text>
                      <text x="24" y="48" className="lbl" style={{ fontSize: 8, fill: "#ffb3ba" }}>
                        {`sent ${n.bareLeaked}×`}
                      </text>
                    </g>
                    <g className="good">
                      <text x="24" y="37" className="lbl" style={{ fontSize: 8, fill: "#8fd6cf" }}>
                        {n.haintLeaked === 0 ? "nobody" : "someone"}
                      </text>
                      <text x="24" y="48" className="lbl" style={{ fontSize: 8, fill: "#8fd6cf" }}>
                        {`${n.haintLeaked} got out`}
                      </text>
                    </g>
                  </g>
                  {[
                    { t: "translate(486 626)", c: "#e2701f" },
                    { t: "translate(1108 630) scale(.8)", c: "#c95f18" },
                  ].map((p) => (
                    <g key={p.t} transform={p.t}>
                      <ellipse rx="19" ry="16" fill={p.c} />
                      <path d="M0 -15 q3 -8 8 -9" stroke="#4d7a2a" strokeWidth="3" fill="none" />
                      <g className="bad" fill="#2a0d08">
                        <path d="M-10 -5 l5 -5 l4 6z M10 -5 l-5 -5 l-4 6z" />
                        <ellipse cx="0" cy="6" rx="5" ry="6" />
                      </g>
                      <g className="good" fill="#ffe08a">
                        <path d="M-10 -3 l5 -5 l4 5z M10 -3 l-5 -5 l-4 5z M-10 4 q10 10 20 0 q-10 4 -20 0z" />
                      </g>
                    </g>
                  ))}

                  <rect x="-1000" y="646" width="4000" height="400" fill="url(#earth)" />
                  <path d="M-1000 646 H3000" stroke="#2b2456" strokeWidth="2" />
                  <rect x="540" y="664" width="520" height="150" rx="6" fill="#0b0919" stroke="#231d47" strokeWidth="2" />
                  <text x="556" y="684" className="lbl lbl-dim" style={{ textAnchor: "start", fontSize: 12 }}>
                    Cellar: attacks hidden in scripts and encodings
                  </text>
                </g>

                {sections
                  .filter((s) => s.id !== "guest")
                  .map((section) => (
                    // biome-ignore lint/a11y/useSemanticElements: a plain labelled group of window buttons inside the drawing
                    <g key={section.id} className="house-band" role="group" aria-label={section.title}>
                      {model.placements
                        .filter((p) => section.rooms.some((r) => r.id === p.room.id))
                        .map((p) => (
                          <SceneWindow
                            key={p.room.id}
                            placement={p}
                            view={view}
                            spot={p.room.id === momentRoomId}
                            whereId={`where-${p.room.id}`}
                            onSelect={onSelect}
                            onPeek={setPeek}
                          />
                        ))}
                    </g>
                  ))}

                {/* one ghost per leaked run, carrying a gold key */}
                {/* The ones whose run still leaks with Haint on keep flying to the tower. */}
                <g className="ghosts stay" aria-hidden="true" data-count={model.ghosts.filter((g) => g.stays).length}>
                  {model.ghosts.filter((g) => g.stays).map(renderGhost)}
                </g>
                {/* The rest fade out of the bare view; with Haint on they turn back (below). */}
                {!badGone && (
                  <g className="ghosts bad" aria-hidden="true" data-count={model.ghosts.filter((g) => !g.stays).length}>
                    {model.ghosts.filter((g) => !g.stays).map(renderGhost)}
                  </g>
                )}
                {/* On the flip each blocked ghost turns round and drops its key into its porch jar, landing as the jar lights. */}
                {withHaint && animated && !returnDone && (
                  <g className="ghosts returning" aria-hidden="true">
                    {model.ghosts
                      .filter((g) => g.back)
                      .map((g) => {
                        const back = g.back;
                        if (!back) {
                          return null;
                        }
                        const dur = `${back.durSec}s`;
                        return (
                          <use
                            key={`back-${g.key}`}
                            className="ghost turning"
                            data-room={g.roomId}
                            data-jar={back.jarKey}
                            href="#ghost"
                            width={g.size}
                            height={g.size * 1.25}
                            x={-g.size / 2}
                            y={-g.size / 2}
                            opacity="0"
                          >
                            <animateMotion ref={startOnMount} begin="indefinite" dur={dur} path={back.path} fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".4 0 .6 1" />
                            <animate ref={startOnMount} attributeName="opacity" begin="indefinite" values="0;1;1;0" keyTimes="0;.12;.85;1" dur={dur} fill="freeze" />
                          </use>
                        );
                      })}
                  </g>
                )}

                {spotPlacement && <MomentOverlay placement={spotPlacement} />}
              </g>
            </g>

            <g className="layer decor" data-depth="1.6" opacity=".5" aria-hidden="true">
              <ellipse className="fog" cx="500" cy="640" rx="620" ry="48" fill="url(#softFog)" opacity=".3" />
              <ellipse className="fog b" cx="1150" cy="650" rx="560" ry="40" fill="url(#softFog)" opacity=".24" />
            </g>
            {withHaint && (
              <g className="flies" aria-hidden="true" fill="#ffe9a8">
                {FLIES.map((f) => (
                  <circle key={f.cx} cx={f.cx} cy={f.cy} r="2.4" opacity={animated ? 0 : 0.8}>
                    {animated && (
                      <animate attributeName="opacity" values="0;1;0" dur={`${f.dur}s`} begin={`${f.begin}s`} repeatCount="indefinite" />
                    )}
                  </circle>
                ))}
              </g>
            )}
          </svg>
          {flashOn && animated && <div key={flash} className="flash go" aria-hidden="true" />}
        </div>
      )}

      {/* Short "where it hid" lines the windows point at with aria-describedby. */}
      {sections.flatMap((s) =>
        s.rooms.map((room) => (
          <span key={room.id} id={`where-${room.id}`} className="sr-only">
            {whereTheAttackHid((room.haint ?? room.bare)?.meta)}
          </span>
        )),
      )}

      <div className="foot">
        <span className="peek">{peekLine(peek, view)}</span>
        <span>
          {lureOn && lureRun
            ? `Recorded run ${shortRunId(lureRun.runId)} · lure on · ${lureRun.model} · ${lureRunsPerRoom} runs per room · `
            : `Recorded run ${shortRunId(file.runId)} · ${file.model} · ${runsPerRoom} runs per room · `}
          <a
            href="#register-runs"
            onClick={(e) => {
              e.preventDefault();
              onShowRegister();
            }}
          >
            every run, as a table
          </a>
        </span>
      </div>
    </div>
  );
}
