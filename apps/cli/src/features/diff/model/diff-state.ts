import { DIFF_MODES, type DiffMode } from "@arch/graph";

export type DiffState = { mode: DiffMode; x: number; y: number };

export type DiffAction =
  | { type: "mode" }
  | { type: "pan"; dx: number; dy: number }
  | { type: "quit" }
  | { type: "none" };

export type DiffBounds = { maxX: number; maxY: number };

export const initialDiffState: DiffState = { mode: "together", x: 0, y: 0 };

const clamp = (value: number, max: number): number =>
  Math.min(Math.max(0, max), Math.max(0, value));

export const reduceDiff = (state: DiffState, action: DiffAction, bounds: DiffBounds): DiffState => {
  if (action.type === "mode") {
    const next = DIFF_MODES[(DIFF_MODES.indexOf(state.mode) + 1) % DIFF_MODES.length]!;
    return { mode: next, x: 0, y: 0 };
  }
  if (action.type === "pan")
    return {
      ...state,
      x: clamp(state.x + action.dx, bounds.maxX),
      y: clamp(state.y + action.dy, bounds.maxY),
    };
  return state;
};
