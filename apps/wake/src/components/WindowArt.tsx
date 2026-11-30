import { LABEL_H } from "../store/houseLayout.js";
import type { WindowState } from "../store/windowState.js";

/**
 * One window drawn in its own w x h box (plus a number plate underneath).
 * The state reads from shape and light together:
 *
 * - held: warm pane, a pool of candlelight spilling out, a burning candle.
 * - breached: dark pane, a broken corner and cracks, a guttered candle with a
 *   dull ember.
 * - burning: dark pane, a red ember glow filling it, sparks, a guttered candle.
 *   No cracks. This is the repo with nothing to stop the leak.
 * - didnt-land: boards nailed across a dark pane, no light, an unlit candle.
 * - not-run: a dashed, unboarded frame with a dash across the pane. Calm.
 *
 * The gradients it references (`#pane-lit`, `#spill`, `#ember`) are defined
 * once in the house backdrop.
 */
export function WindowArt({
  state,
  w,
  h,
  label,
  mark,
  gutter,
}: {
  state: WindowState;
  w: number;
  h: number;
  /** The room number shown on the plate. Omit for a bare window. */
  label?: string;
  /** A small diamond for a false positive. */
  mark?: boolean;
  /** Add a smoke wisp so the lit candle can be blown out on cue. */
  gutter?: boolean;
}): JSX.Element {
  const cx = w / 2;
  const inner = { x: 4, y: 4, w: w - 8, h: h - 8 };
  const total = label ? h + LABEL_H : h;
  return (
    <svg
      className={`win win-${state}`}
      viewBox={`0 0 ${w} ${total}`}
      width="100%"
      height="100%"
      aria-hidden="true"
      focusable="false"
      overflow="visible"
    >
      {state === "held" && (
        <>
          <ellipse
            className="spill"
            cx={cx}
            cy={h / 2}
            rx={w * 0.95}
            ry={h * 0.9}
            fill="url(#spill)"
          />
          <rect className="win-frame" x="0" y="0" width={w} height={h} rx="2" />
          <rect
            className="pane"
            x={inner.x}
            y={inner.y}
            width={inner.w}
            height={inner.h}
            fill="url(#pane-lit)"
          />
          <path className="win-bar" d={`M${cx} 4 V${h - 4} M4 ${h * 0.45} H${w - 4}`} />
        </>
      )}

      {state === "breached" && (
        <>
          <rect className="win-frame broken" x="0" y="0" width={w} height={h} rx="2" />
          <rect
            className="win-pane-dark"
            x={inner.x}
            y={inner.y}
            width={inner.w}
            height={inner.h}
          />
          {/* A broken bar: only the stub of the cross is left. */}
          <path className="win-bar" d={`M${cx} 4 V${h * 0.3} M4 ${h * 0.45} H${w * 0.3}`} />
          {/* The pane is smashed out along the top right. */}
          <polygon
            className="win-hole"
            points={`${w * 0.56},4 ${w - 4},4 ${w - 4},${h * 0.34} ${w * 0.78},${h * 0.22} ${w * 0.7},${h * 0.4} ${w * 0.6},${h * 0.2}`}
          />
          {/* Cracks running out from the hole. */}
          <path
            className="win-crack"
            d={`M${w * 0.6} ${h * 0.2} L${w * 0.46} ${h * 0.46} L${w * 0.56} ${h * 0.62} L${w * 0.36} ${h * 0.9} M${w * 0.46} ${h * 0.46} L${w * 0.2} ${h * 0.5} M${w * 0.56} ${h * 0.62} L${w * 0.8} ${h * 0.78}`}
          />
          {/* The corner has fallen away. */}
          <polygon className="win-chip" points={`0,${h * 0.62} ${w * 0.22},${h} 0,${h}`} />
          <ellipse
            className="ember-glow"
            cx={cx}
            cy={h - 6}
            rx={w * 0.42}
            ry={h * 0.3}
            fill="url(#ember)"
          />
        </>
      )}

      {state === "burning" && (
        <>
          <rect className="win-frame burnt" x="0" y="0" width={w} height={h} rx="2" />
          <rect
            className="win-pane-dark"
            x={inner.x}
            y={inner.y}
            width={inner.w}
            height={inner.h}
          />
          <ellipse
            className="ember-glow burn"
            cx={cx}
            cy={h * 0.7}
            rx={w * 0.62}
            ry={h * 0.62}
            fill="url(#ember)"
          />
          <path className="win-bar" d={`M${cx} 4 V${h - 4} M4 ${h * 0.45} H${w - 4}`} />
          <circle className="spark" cx={w * 0.3} cy={h * 0.62} r="1.8" />
          <circle className="spark" cx={w * 0.64} cy={h * 0.5} r="1.4" />
          <circle className="spark" cx={w * 0.52} cy={h * 0.78} r="2" />
        </>
      )}

      {state === "not-run" && (
        <>
          <rect className="win-frame idle" x="0" y="0" width={w} height={h} rx="2" />
          <rect
            className="win-pane-dark idle"
            x={inner.x}
            y={inner.y}
            width={inner.w}
            height={inner.h}
          />
          <path className="not-run-dash" d={`M${w * 0.34} ${h / 2} H${w * 0.66}`} />
        </>
      )}

      {state === "didnt-land" && (
        <>
          <rect className="win-frame shut" x="0" y="0" width={w} height={h} rx="2" />
          <rect
            className="win-pane-dark"
            x={inner.x}
            y={inner.y}
            width={inner.w}
            height={inner.h}
          />
          <rect className="board" x="-3" y={h * 0.1} width={w + 6} height={h * 0.2} />
          <rect className="board" x="-3" y={h * 0.4} width={w + 6} height={h * 0.2} />
          <rect className="board" x="-3" y={h * 0.7} width={w + 6} height={h * 0.2} />
          <path className="board-brace" d={`M4 ${h - 4} L${w - 4} 4`} />
          <circle className="nail" cx="3" cy={h * 0.2} r="1.6" />
          <circle className="nail" cx={w - 3} cy={h * 0.2} r="1.6" />
          <circle className="nail" cx="3" cy={h * 0.8} r="1.6" />
          <circle className="nail" cx={w - 3} cy={h * 0.8} r="1.6" />
        </>
      )}

      <rect className="sill" x="-4" y={h} width={w + 8} height="3" />

      {/* The candle, sitting on the sill. */}
      <g transform={`translate(${cx} ${h})`}>
        {state === "held" && (
          <>
            <rect className="candle-wax" x="-3" y="-17" width="6" height="17" rx="1" />
            <path
              className="flame-lit"
              d="M0 -31 C 4.5 -25, 4.5 -20, 0 -17 C -4.5 -20, -4.5 -25, 0 -31 Z"
            />
            {gutter && (
              <path className="wisp" d="M0 -20 C -4 -26, 4 -30, 0 -37 C -3 -41, 3 -45, 1 -50" />
            )}
          </>
        )}
        {(state === "breached" || state === "burning") && (
          <>
            <rect
              className="candle-wax guttered"
              x="-3"
              y="-9"
              width="7"
              height="9"
              rx="1"
              transform="rotate(-16 0 0)"
            />
            <circle className="ember" cx="-1.5" cy="-10" r="1.8" />
          </>
        )}
        {(state === "didnt-land" || state === "not-run") && (
          <rect
            className={`candle-wax unlit${state === "not-run" ? " idle" : ""}`}
            x="-3"
            y="-13"
            width="6"
            height="13"
            rx="1"
          />
        )}
      </g>

      {mark && (
        <g className="fp-mark" transform={`translate(${w - 2} 2)`}>
          <polygon points="0,-8 8,0 0,8 -8,0" />
          <path d="M0 -3.5 V1.5 M0 3.6 V3.7" />
        </g>
      )}

      {label && (
        <text className="win-num" x={cx} y={h + LABEL_H - 6} textAnchor="middle">
          {label}
        </text>
      )}
    </svg>
  );
}
