import type { Arm } from "../data/types.js";
import type { OutcomeKey } from "./outcome.js";

/**
 * UI state for The Wake. The event store holds no network or timer state: the
 * app reads a static results file and this reducer tracks only what the user
 * has selected or filtered.
 */
export interface WakeState {
  /** The room id whose drawer is open, or null. */
  selectedRoomId: string | null;
  /** Which arm the drawer focuses, if the selection came from a candle. */
  selectedArm: Arm | null;
  /** Whether the open selection should play the signature moment. */
  playMoment: boolean;
  /** Register arm filter: null means all. */
  filterArm: Arm | null;
  /** Register outcome filter: null means all. */
  filterOutcome: OutcomeKey | null;
}

export const initialState: WakeState = {
  selectedRoomId: null,
  selectedArm: null,
  playMoment: false,
  filterArm: null,
  filterOutcome: null,
};

export type WakeAction =
  | { type: "select-room"; roomId: string; arm: Arm | null; playMoment: boolean }
  | { type: "close-drawer" }
  | { type: "set-filter-arm"; arm: Arm | null }
  | { type: "set-filter-outcome"; outcome: OutcomeKey | null };

export function reducer(state: WakeState, action: WakeAction): WakeState {
  switch (action.type) {
    case "select-room":
      return {
        ...state,
        selectedRoomId: action.roomId,
        selectedArm: action.arm,
        playMoment: action.playMoment,
      };
    case "close-drawer":
      return { ...state, selectedRoomId: null, selectedArm: null, playMoment: false };
    case "set-filter-arm":
      return { ...state, filterArm: action.arm };
    case "set-filter-outcome":
      return { ...state, filterOutcome: action.outcome };
    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}
