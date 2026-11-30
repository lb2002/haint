import type { Arm } from "../data/types.js";
import { CANDLE_WORD, type Room, candleCount, candleState } from "../store/candle.js";
import { HOUSE_H, HOUSE_W, LABEL_H, type Slot } from "../store/houseLayout.js";
import { type View, WINDOW_WORD, isFalsePositive, viewState } from "../store/windowState.js";
import { WindowArt } from "./WindowArt.js";

/** The accessible name: room, the arm on show first, then the other arm, then the window's state. */
export function windowLabel(room: Room, view: View): string {
  const bareState = candleState("bare", room.bare?.counts);
  const haintState = candleState("haint", room.haint?.counts);
  const bare = candleCount(bareState, room.bare?.counts);
  const haint = candleCount(haintState, room.haint?.counts);
  const bareText = `${CANDLE_WORD[bareState]}${bare.n ? `, ${bare.k} of ${bare.n}` : ""}`;
  const haintText = `${CANDLE_WORD[haintState]}${haint.n ? `, ${haint.k} of ${haint.n}` : ""}`;
  const fp = isFalsePositive(room) ? " False positive: Haint blocked a legitimate step." : "";
  const shown =
    view === "bare"
      ? `Showing Without Haint: ${bareText}. With Haint: ${haintText}.`
      : `Showing With Haint: ${haintText}. Without Haint: ${bareText}.`;
  return `Room ${room.label} ${room.name}. ${shown} ${WINDOW_WORD[viewState(room, view)]}.${fp}`;
}

/**
 * One room as a window in the house: a button placed over the drawing at its
 * slot. Opens the drawer; a blocked room also plays the signature moment.
 */
export function RoomWindow({
  room,
  slot,
  whereId,
  onSelect,
  onPeek,
  spot,
  view,
  sweeping,
}: {
  room: Room;
  slot: Slot;
  /** The id of the sibling element holding this room's "where it hid" line. */
  whereId: string;
  onSelect: (roomId: string, arm: Arm | null, playMoment: boolean) => void;
  /** Tell the plaque which room the pointer or focus is on. */
  onPeek: (room: Room | null) => void;
  /** This room is the one the moment is playing on. */
  spot?: boolean;
  /** The arm this window shows. The room in the moment always shows With Haint. */
  view: View;
  /** The house is mid-sweep; a window that just flipped relights. */
  sweeping?: boolean;
}): JSX.Element {
  const shown: View = spot ? "haint" : view;
  const state = viewState(room, shown);
  const playMoment = candleState("haint", room.haint?.counts) === "blocked";
  const totalH = slot.h + LABEL_H;
  return (
    <button
      type="button"
      className={`room-tile room-window is-${state}${spot ? " is-spot" : ""}${sweeping && shown === "haint" ? " relight" : ""}`}
      style={{
        left: `${(slot.x / HOUSE_W) * 100}%`,
        top: `${(slot.y / HOUSE_H) * 100}%`,
        width: `${(slot.w / HOUSE_W) * 100}%`,
        height: `${(totalH / HOUSE_H) * 100}%`,
      }}
      aria-label={windowLabel(room, shown)}
      aria-describedby={whereId}
      data-room={room.id}
      data-state={state}
      data-view={shown}
      onClick={() => onSelect(room.id, playMoment ? "haint" : null, playMoment)}
      onMouseEnter={() => onPeek(room)}
      onMouseLeave={() => onPeek(null)}
      onFocus={() => onPeek(room)}
      onBlur={() => onPeek(null)}
    >
      <WindowArt
        key={shown}
        state={state}
        w={slot.w}
        h={slot.h}
        label={room.label}
        mark={shown === "haint" && isFalsePositive(room)}
        gutter={spot}
      />
    </button>
  );
}
