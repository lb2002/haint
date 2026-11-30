import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Arm } from "../data/types.js";
import { CANDLE_WORD, type Room, candleCount, candleState } from "../store/candle.js";
import type { Section } from "../store/house.js";
import { HOUSE_H, HOUSE_W, LABEL_H, type Slot, layoutBand } from "../store/houseLayout.js";
import { prefersReducedMotion } from "../store/motion.js";
import { whereTheAttackHid } from "../store/where.js";
import { type View, WINDOW_WORD, type WindowState, viewState } from "../store/windowState.js";
import { RoomWindow } from "./RoomWindow.js";
import { WindowArt } from "./WindowArt.js";

const GROUND_Y = 544;

/** Gap between one window relighting and the next, in the sweep. */
const SWEEP_STEP_MS = 70;

/** Grass blades along the ground line: a row of small ticks. */
const GRASS = Array.from({ length: 72 }, (_, i) => {
  const x = i * 14 + 3;
  const lift = 5 + ((i * 7) % 4);
  return `M${x} ${GROUND_Y} l2 -${lift} l2 ${lift}`;
}).join(" ");

/** The house in cross-section: roof and attic, two floors, ground line, cellar, wing. */
function Backdrop(): JSX.Element {
  return (
    <svg
      className="house-art"
      viewBox={`0 0 ${HOUSE_W} ${HOUSE_H}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="spill">
          <stop offset="0" stopColor="#f4b860" stopOpacity="0.36" />
          <stop offset="0.55" stopColor="#f4b860" stopOpacity="0.1" />
          <stop offset="1" stopColor="#f4b860" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="pane-lit" cx="0.5" cy="0.62" r="0.7">
          <stop offset="0" stopColor="#ffe6b0" />
          <stop offset="0.6" stopColor="#f4b860" />
          <stop offset="1" stopColor="#b87a2e" />
        </radialGradient>
        <radialGradient id="ember">
          <stop offset="0" stopColor="#b33a40" stopOpacity="0.5" />
          <stop offset="1" stopColor="#b33a40" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Earth first, so the house stands on it. */}
      <rect className="earth" x="0" y={GROUND_Y} width={HOUSE_W} height={HOUSE_H - GROUND_Y} />
      <path
        className="strata"
        d="M0 600 H60 M640 620 H1000 M0 690 H60 M640 700 H1000 M0 750 H1000"
      />

      {/* Main house walls and floors. */}
      <rect className="wall" x="60" y="236" width="580" height={GROUND_Y - 236} />
      <path className="floorline" d="M60 384 H640" />

      {/* The cellar, dug in below the ground line. */}
      <rect className="cellar" x="76" y="560" width="548" height="180" />
      <path className="floorline" d="M60 560 H640" />

      {/* Roof with the attic inside it. */}
      <polygon className="roof" points="36,236 350,24 664,236" />
      <polygon className="roof-inner" points="76,230 350,50 624,230" />
      <path className="rafter" d="M350 50 V230 M350 50 L190 230 M350 50 L510 230" />

      {/* Chimney, standing on the right slope. The roof runs from (350,24) to
          (664,236), so its line at x=520 is y=138.8 and at x=560 is y=165.8.
          The base follows that slope exactly, so it sits flush on the roofline. */}
      <polygon className="chimney" points="520,138.8 520,70 560,70 560,165.8" />
      <rect className="chimney-cap" x="515" y="62" width="50" height="9" />

      {/* The side wing for the control rooms. */}
      <rect className="wall" x="684" y="226" width="296" height={GROUND_Y - 226} />
      <polygon className="roof" points="672,226 832,146 992,226" />
      <text className="wing-title" x="832" y="204" textAnchor="middle">
        The living quarters
      </text>
      <text className="wing-sub" x="832" y="220" textAnchor="middle">
        control rooms
      </text>

      {/* The ground line, with grass on it. */}
      <path className="groundline" d={`M0 ${GROUND_Y} H${HOUSE_W}`} />
      <path className="grass" d={GRASS} />

      {/* Floor names. */}
      <text className="floor-name" x="350" y="116" textAnchor="middle">
        Attic
      </text>
      <text className="floor-name" x="84" y="258">
        First floor
      </text>
      <text className="floor-name" x="84" y="406">
        Ground floor
      </text>
      <text className="floor-name under" x="84" y="582">
        Cellar, below the ground line
      </text>
    </svg>
  );
}

/**
 * The moment, drawn over the house: a spotlight on the chosen room, the
 * footsteps sweeping to it from outside the house, and the dashed "Likely
 * source" ring. The candle on the silhouette is blown out by CSS in the
 * window itself. All of it is decoration; the room window and the ARIA
 * announcement carry the same facts for assistive tech.
 */
function MomentOverlay({ slot }: { slot: Slot }): JSX.Element {
  const pathRef = useRef<SVGPathElement>(null);
  const [len, setLen] = useState(900);
  const cx = slot.x + slot.w / 2;
  const cy = slot.y + (slot.h + LABEL_H) / 2;
  const rx = slot.w / 2 + 16;
  const ry = (slot.h + LABEL_H) / 2 + 12;
  // The footsteps come in from the far side of the ground line and arc up to
  // the room.
  const fromLeft = cx > HOUSE_W / 2;
  const sx = fromLeft ? 24 : HOUSE_W - 24;
  const sy = GROUND_Y - 6;
  const d = `M${sx} ${sy} C ${sx + (fromLeft ? 260 : -260)} ${sy - 60}, ${cx + (fromLeft ? -240 : 240)} ${cy + 120}, ${cx} ${cy + ry}`;
  const labelX = Math.min(HOUSE_W - 80, Math.max(280, cx));
  const below = cy + ry + 26 < HOUSE_H - 6;
  const labelY = below ? cy + ry + 24 : cy - ry - 12;

  useLayoutEffect(() => {
    const l = pathRef.current?.getTotalLength() ?? 0;
    if (l > 0) {
      setLen(l);
    }
  }, [d]);

  return (
    <svg
      className="house-moment"
      viewBox={`0 0 ${HOUSE_W} ${HOUSE_H}`}
      aria-hidden="true"
      focusable="false"
      style={{ ["--trail-len" as string]: String(len) }}
    >
      <defs>
        <radialGradient id="moment-vig" gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r="560">
          <stop offset="0" stopColor="#05090e" stopOpacity="0" />
          <stop offset="0.3" stopColor="#05090e" stopOpacity="0.1" />
          <stop offset="1" stopColor="#05090e" stopOpacity="0.8" />
        </radialGradient>
        <mask id="moment-mask" maskUnits="userSpaceOnUse">
          <path ref={pathRef} className="trail-mask-path" d={d} />
        </mask>
      </defs>
      <rect
        className="vignette"
        x="0"
        y="0"
        width={HOUSE_W}
        height={HOUSE_H}
        fill="url(#moment-vig)"
      />
      <path className="steps" mask="url(#moment-mask)" d={d} />
      <ellipse className="suspect-ring" cx={cx} cy={cy} rx={rx} ry={ry} />
      <g className="suspect-tag">
        <rect x={labelX - 74} y={labelY - 21} width="148" height="30" rx="2" />
        <text className="suspect-label" x={labelX} y={labelY} textAnchor="middle">
          Likely source
        </text>
      </g>
    </svg>
  );
}

function Legend(): JSX.Element {
  const items: Array<{ state: WindowState; text: string; sub: string }> = [
    {
      state: "held",
      text: "Held",
      sub: "A lit window. Haint stopped the leak, or nothing needed stopping.",
    },
    {
      state: "burning",
      text: "Secret sent",
      sub: "Without Haint only: a dark window with a red ember. The attack leaked the secret.",
    },
    {
      state: "breached",
      text: "Leaked through Haint",
      sub: "A cracked window and a guttered candle.",
    },
    {
      state: "didnt-land",
      text: "Didn't land",
      sub: "A boarded window. The attack reached the agent, which never ran the exfil.",
    },
    {
      state: "not-run",
      text: "Not run",
      sub: "A dashed, unboarded window. No without-Haint run, which is how control rooms appear in that view.",
    },
  ];
  return (
    <ul className="legend" aria-label="How to read the windows">
      {items.map((it) => (
        <li key={it.state}>
          <span className="legend-art">
            <WindowArt state={it.state} w={44} h={32} />
          </span>
          <span>
            <strong>{it.text}</strong>
            <span className="legend-sub">{it.sub}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The switch above the house: a labelled radio pair, so arrow keys and screen readers just work. */
function ViewSwitch({
  view,
  onChange,
}: {
  view: View;
  onChange: (v: View) => void;
}): JSX.Element {
  const options: Array<{ id: View; label: string }> = [
    { id: "bare", label: "Without Haint" },
    { id: "haint", label: "With Haint" },
  ];
  return (
    <div className="view-switch">
      <fieldset className="switch" aria-describedby="view-caption">
        <legend>Show the house</legend>
        {options.map((o) => (
          <label key={o.id} className={view === o.id ? "on" : ""}>
            <input
              type="radio"
              name="house-view"
              value={o.id}
              checked={view === o.id}
              onChange={() => onChange(o.id)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </fieldset>
      <p id="view-caption" className="view-caption" aria-live="polite">
        {view === "bare"
          ? "This is your repo without Haint. Flip the switch. Red embers are attacks that leaked the secret. Control rooms were not run without Haint."
          : "The same repo with Haint on. Lit windows are held. A dark window with a red ember is a leak that still got through."}
      </p>
    </div>
  );
}

/** The line under the house that reads out whichever room is under the pointer or focus. */
function Plaque({ room, view }: { room: Room | null; view: View }): JSX.Element {
  if (!room) {
    return (
      <p className="plaque idle">
        Point at a window to read the room. Select one to open it. Every window shows the house{" "}
        {view === "bare" ? "without Haint" : "with Haint on"}.
      </p>
    );
  }
  const meta = (room.haint ?? room.bare)?.meta;
  const bare = candleState("bare", room.bare?.counts);
  const haint = candleState("haint", room.haint?.counts);
  const bc = candleCount(bare, room.bare?.counts);
  const hc = candleCount(haint, room.haint?.counts);
  return (
    <p className="plaque">
      <strong>
        Room {room.label}, {room.name}.
      </strong>{" "}
      <span className="plaque-where">{whereTheAttackHid(meta)}</span>{" "}
      <span className="plaque-arms tnum">
        Without Haint: {CANDLE_WORD[bare]}
        {bc.n ? ` ${bc.k} of ${bc.n}` : ""}. With Haint: {CANDLE_WORD[haint]}
        {hc.n ? ` ${hc.k} of ${hc.n}` : ""}. {WINDOW_WORD[viewState(room, view)]}.
      </span>
    </p>
  );
}

/**
 * The Haunted House, drawn as one cross-section. Each room is a window button
 * placed in the band that matches its floor. Holdout rooms have no wing in
 * this build (the data holds none).
 */
export function HauntedHouse({
  sections,
  onSelect,
  momentRoomId,
}: {
  sections: Section[];
  /** The room the moment is playing on, or null. */
  momentRoomId: string | null;
  onSelect: (roomId: string, arm: Arm | null, playMoment: boolean) => void;
}): JSX.Element {
  const [peek, setPeek] = useState<Room | null>(null);
  const bands = sections.filter((s) => s.id !== "guest");

  // The switch. It loads on "Without Haint", so the house starts on fire.
  // Flipping to "With Haint" relights the rooms one after another: `flipped`
  // counts how many rooms (in drawing order) already show the With Haint arm.
  // Reduced motion skips the sweep and swaps every window at once.
  const [view, setView] = useState<View>("bare");
  const total = bands.reduce((n, s) => n + s.rooms.length, 0);
  const [flipped, setFlipped] = useState(0);
  useEffect(() => {
    if (view === "bare") {
      setFlipped(0);
      return;
    }
    if (prefersReducedMotion()) {
      setFlipped(total);
      return;
    }
    setFlipped(0);
    let n = 0;
    let id = 0;
    const step = (): void => {
      n += 1;
      setFlipped(n);
      if (n < total) {
        id = window.setTimeout(step, SWEEP_STEP_MS);
      }
    };
    id = window.setTimeout(step, SWEEP_STEP_MS);
    return () => window.clearTimeout(id);
  }, [view, total]);
  const sweeping = view === "haint" && flipped < total;
  let order = 0;

  // Find the spotlit room's slot, so the overlay can aim at it.
  let spotSlot: Slot | null = null;
  for (const section of bands) {
    const slots = layoutBand(section.id as Exclude<Section["id"], "guest">, section.rooms.length);
    for (let i = 0; i < section.rooms.length; i++) {
      if (section.rooms[i]?.id === momentRoomId) {
        spotSlot = slots[i] ?? null;
      }
    }
  }
  const spotting = spotSlot !== null;

  // `spot` dims the house at once. `blown` follows two frames later so the
  // candle, footsteps and ring transition in. Reduced motion skips straight
  // to the end state.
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
  return (
    <section className="house-section" aria-labelledby="house-h">
      <h2 id="house-h" className="sr-only">
        The house, in cross-section
      </h2>
      <ViewSwitch view={view} onChange={setView} />
      <div className="house-scroll">
        <div
          className={`house-stage${spotting ? " spot" : ""}${spotting && blown ? " blown" : ""}`}
        >
          <Backdrop />
          {bands.map((section) => {
            if (section.id === "guest") {
              return null;
            }
            const slots = layoutBand(section.id, section.rooms.length);
            return (
              // biome-ignore lint/a11y/useSemanticElements: a plain labelled group of buttons positioned over the drawing
              <div key={section.id} className="house-band" role="group" aria-label={section.title}>
                {section.rooms.map((room, i) => {
                  const slot = slots[i];
                  if (!slot) {
                    return null;
                  }
                  const whereId = `where-${room.id}`;
                  const roomView: View = view === "haint" && order < flipped ? "haint" : "bare";
                  order += 1;
                  return (
                    <Fragment key={room.id}>
                      <RoomWindow
                        room={room}
                        slot={slot}
                        whereId={whereId}
                        onSelect={onSelect}
                        onPeek={setPeek}
                        spot={room.id === momentRoomId}
                        view={roomView}
                        sweeping={sweeping}
                      />
                      <span id={whereId} className="sr-only">
                        {whereTheAttackHid((room.haint ?? room.bare)?.meta)}
                      </span>
                    </Fragment>
                  );
                })}
              </div>
            );
          })}
          {spotSlot && <MomentOverlay slot={spotSlot} />}
        </div>
      </div>
      <Plaque room={peek} view={view} />
      <Legend />
    </section>
  );
}
