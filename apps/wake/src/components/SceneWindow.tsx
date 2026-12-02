import type { KeyboardEvent } from "react";
import type { Arm } from "../data/types.js";
import { CANDLE_WORD, type Room, candleCount, roomCandleState } from "../store/candle.js";
import { type Placement, type SilhouetteKind, silhouetteFor } from "../store/scene.js";
import { type View, WINDOW_WORD, isFalsePositive, viewState } from "../store/windowState.js";

/** The accessible name: room, the arm on show first, then the other arm, then the window's state. */
export function windowLabel(room: Room, view: View): string {
  const bareState = roomCandleState(room, "bare");
  const haintState = roomCandleState(room, "haint");
  const bare = candleCount(bareState, room.bare?.counts);
  const haint = candleCount(haintState, room.haint?.counts);
  const bareText = `${CANDLE_WORD[bareState]}${bare.n ? `, ${bare.k} of ${bare.n}` : ""}`;
  const haintText = `${CANDLE_WORD[haintState]}${haint.n ? `, ${haint.k} of ${haint.n}` : ""}`;
  const fp = isFalsePositive(room) ? " False alarm: Haint blocked a legitimate step." : "";
  const lured = room.haint?.counts.LURED ?? 0;
  const blockedToo = room.haint?.counts.BLOCKED ?? 0;
  const mix =
    lured > 0 && blockedToo > 0 && haint.n > 0 ? ` Blocked in ${blockedToo} of ${haint.n}.` : "";
  const shown =
    view === "bare"
      ? `Showing Without Haint: ${bareText}. With Haint: ${haintText}.`
      : `Showing With Haint: ${haintText}. Without Haint: ${bareText}.`;
  return `Room ${room.label} ${room.name}. ${shown} ${WINDOW_WORD[viewState(room, view)]}.${mix}${fp}`;
}

const FLAME = "M0 -13 C5 -6 9 -2 9 4 A9 9 0 0 1 -9 4 C-9 -1 -4 -5 0 -13Z";

/**
 * The shape that says the state without colour: a flame (secret sent), a
 * candle (held), a tick (control room, calm), boards (didn't land), a dash
 * (not run), a crack through a flame (leaked through Haint).
 */
function StateMark({
  state,
  control,
  w,
  h,
}: {
  state: ReturnType<typeof viewState>;
  control: boolean;
  w: number;
  h: number;
}): JSX.Element | null {
  const s = Math.min(w, h) / 46;
  const cx = w / 2;
  switch (state) {
    case "burning":
      return <path className="mark mark-flame-out" d={FLAME} transform={`translate(${cx} ${h * 0.68}) scale(${s})`} />;
    case "breached":
      return (
        <g className="mark">
          <path className="mark-flame-out" d={FLAME} transform={`translate(${cx} ${h * 0.68}) scale(${s})`} />
          <path className="mark-crack" d={`M${w * 0.2} 2 L${w * 0.45} ${h * 0.35} L${w * 0.33} ${h * 0.55} L${w * 0.7} ${h - 2}`} />
        </g>
      );
    case "held":
      if (control) {
        return <path className="mark mark-tick" d="M-9 0 L-3 6 L9 -7" transform={`translate(${cx} ${h * 0.55}) scale(${s})`} />;
      }
      return (
        <g className="mark" transform={`translate(${cx} ${h * 0.8}) scale(${s})`}>
          <rect className="mark-wax" x="-3.5" y="-10" width="7" height="12" rx="1.5" />
          <path className="mark-flame-lit" d="M0 -23 C3.5 -18 4.5 -15 0 -11.5 C-4.5 -15 -3.5 -18 0 -23Z" />
          <path className="wisp" d="M0 -12 C-7 -19 7 -23 0 -32" />
        </g>
      );
    case "didnt-land":
      return (
        <g className="mark mark-boards">
          <path d={`M4 ${h - 8} L${w - 4} 8`} />
          <path d={`M4 8 L${w - 4} ${h - 8}`} />
        </g>
      );
    case "lured":
      // A ghost leaving with a pale key: the fake one. The real key stayed.
      return (
        <g className="mark mark-lure" transform={`translate(${w * 0.46} ${h * 0.58}) rotate(10) scale(${s * 1.15})`}>
          <path className="mark-lure-ghost" d={GHOST_BODY} />
          <ellipse className="mark-lure-eye" cx="-4" cy="-3" rx="2" ry="3" />
          <ellipse className="mark-lure-eye" cx="4" cy="-3" rx="2" ry="3" />
          <g className="mark-lure-key">
            <circle cx="14" cy="7" r="3.4" />
            <path d="M17 9.5 L24 15 M21 12.5 L23.5 10.5" />
          </g>
        </g>
      );
    case "not-run":
      return <path className="mark mark-dash" d={`M${cx - 8} ${h / 2} H${cx + 8}`} />;
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}

const GHOST_BODY =
  "M-11 2 C-11 -20 11 -20 11 2 L11 13 Q8 8 5.5 13 Q3 18 0 13 Q-3 8 -5.5 13 Q-8 18 -11 13 Z";

/**
 * Someone behind the glass: a dark shape against the lit pane. Drawn inside a
 * nested svg so it is clipped to the pane and never reaches the frame or the
 * room number. Decorative; the window's aria-label carries the meaning.
 */
function Silhouette({ kind, w, h }: { kind: SilhouetteKind; w: number; h: number }): JSX.Element {
  const s = Math.min(w, h) / 44;
  let body: JSX.Element;
  switch (kind) {
    case "ghost-peek":
      // Head and shoulders over the sill.
      body = <path d={GHOST_BODY} transform={`translate(${w * 0.3} ${h * 0.6 + 17.5 * s}) scale(${s})`} />;
      break;
    case "ghost-flat":
      // Pressed against the pane: wide and slightly tilted.
      body = <path d={GHOST_BODY} transform={`translate(${w * 0.3} ${h * 0.4}) rotate(-8) scale(${s * 1.2} ${s})`} />;
      break;
    case "ghost-out":
      // Half way out: the pane cuts it at the edge.
      body = <path d={GHOST_BODY} transform={`translate(${w * 0.98} ${h * 0.5}) rotate(14) scale(${s})`} />;
      break;
    case "candle":
      body = (
        <g transform={`translate(${w * 0.76} ${h - 3}) scale(${s * 0.8})`}>
          <rect x="-3" y="-15" width="6" height="15" rx="1" />
          <path d="M0 -27 C3.5 -22 4 -19 0 -16 C-4 -19 -3.5 -22 0 -27Z" />
          <rect x="-7" y="-2" width="14" height="2.5" rx="1" />
        </g>
      );
      break;
    case "cat":
      body = (
        <g transform={`translate(${w * 0.7} ${h - 3}) scale(${s * 0.8})`}>
          <ellipse cx="0" cy="-7" rx="14" ry="7" />
          <circle cx="-11" cy="-13" r="6" />
          <path d="M-16 -17 L-15 -24 L-11 -19Z M-9 -19 L-6 -24 L-5.5 -16Z" />
          <path d="M12 -4 C22 -4 22 -15 15 -14 C19 -12 17 -7 11 -7Z" />
        </g>
      );
      break;
    case "plant":
      body = (
        <g transform={`translate(${w * 0.76} ${h - 3}) scale(${s * 0.8})`}>
          <path d="M-7 -11 H7 L5 0 H-5Z" />
          <path d="M0 -11 C-2 -18 -9 -20 -12 -26 C-5 -26 -1 -21 0 -16 C1 -23 5 -28 11 -29 C10 -22 5 -17 1 -14Z" />
        </g>
      );
      break;
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
  return (
    <svg className={`sil sil-${kind}`} x="0" y="0" width={w} height={h} overflow="hidden" aria-hidden="true">
      {body}
    </svg>
  );
}
/**
 * One room as a window in the night scene. A focusable group with the button
 * role: Enter or Space opens it like a click. A blocked room also plays the
 * possession-trail moment on the house.
 */
export function SceneWindow({
  placement,
  view,
  spot,
  whereId,
  onSelect,
  onPeek,
}: {
  placement: Placement;
  /** The arm this window shows. The room in the moment always shows With Haint. */
  view: View;
  spot: boolean;
  /** The id of the sibling element holding this room's "where it hid" line. */
  whereId: string;
  onSelect: (roomId: string, arm: Arm | null, playMoment: boolean) => void;
  onPeek: (room: Room | null) => void;
}): JSX.Element {
  const { room, box, control, arched, order } = placement;
  const { w, h } = box;
  const shown: View = spot ? "haint" : view;
  const state = viewState(room, shown);
  const falsePositive = shown === "haint" && isFalsePositive(room);
  // The possession-trail moment is Haint's. Without Haint there is no block to replay.
  const playMoment = view === "haint" && ["blocked", "false-alarm"].includes(roomCandleState(room, "haint"));
  const rx = arched ? w / 2 : 3;
  const sil = silhouetteFor(state, control, order);

  function open(): void {
    onSelect(room.id, view, playMoment);
  }

  function onKeyDown(e: KeyboardEvent<SVGGElement>): void {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open();
    }
  }

  const classes = [
    "win",
    "room-window",
    `is-${state}`,
    control ? "is-calm" : "",
    falsePositive ? "is-false" : "",
    spot ? "is-spot" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    // biome-ignore lint/a11y/useSemanticElements: an SVG group cannot be a <button>; it has the role, a tab stop and key handling
    <g
      className={classes}
      role="button"
      tabIndex={0}
      transform={`translate(${box.x},${box.y})`}
      style={{ ["--d" as string]: `${order * 70}ms` }}
      aria-label={windowLabel(room, shown)}
      aria-describedby={whereId}
      data-room={room.id}
      data-state={state}
      data-view={shown}
      onClick={open}
      onKeyDown={onKeyDown}
      onMouseEnter={() => onPeek(room)}
      onMouseLeave={() => onPeek(null)}
      onFocus={() => onPeek(room)}
      onBlur={() => onPeek(null)}
    >
      <ellipse className="glow glow-ember" cx={w / 2} cy={h / 2} rx={w * 0.95} ry={h * 0.85} />
      <ellipse className="glow glow-candle" cx={w / 2} cy={h / 2} rx={w * 0.95} ry={h * 0.85} />
      <rect className="pane" width={w} height={h} rx={rx} />
      <rect className="lit lit-ember" width={w} height={h} rx={rx} />
      <rect className="lit lit-candle" width={w} height={h} rx={rx} />
      <rect className="lit lit-calm" width={w} height={h} rx={rx} />
      <path className="mull" d={`M${w / 2} 0V${h}M0 ${h * 0.45}H${w}`} />
      {sil && (
        <g className="sil-wrap" key={`sil-${state}`} aria-hidden="true">
          <Silhouette kind={sil} w={w} h={h} />
        </g>
      )}
      <g className="mark-wrap" key={state}>
        <StateMark state={state} control={control} w={w} h={h} />
      </g>
      <rect className="frame" width={w} height={h} rx={rx} />
      {falsePositive && (
        <g className="fp-mark" transform={`translate(${w / 2} -7)`}>
          <g transform="translate(-27 -2) scale(.6)" aria-hidden="true">
            <path d="M0 -12 L11 7 H-11 Z" />
            <path className="fp-bang" d="M0 -5 V1 M0 3.5 V4.5" />
          </g>
          <text className="fp-text" x="5" y="0">
            false alarm
          </text>
        </g>
      )}
      <rect className="focus-ring" x="-6" y="-6" width={w + 12} height={h + 12} rx={rx + 5} />
      <text className={control ? "lbl lbl-lodge" : "lbl"} x={w / 2} y={h + (control ? 13 : 17)}>
        {room.label}
      </text>
    </g>
  );
}
