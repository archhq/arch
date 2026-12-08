import type { DiffAction } from "../model/diff-state.ts";

export type DiffKey = {
  upArrow?: boolean;
  downArrow?: boolean;
  leftArrow?: boolean;
  rightArrow?: boolean;
  escape?: boolean;
};

export const PAN_STEP_X = 8;
export const PAN_STEP_Y = 3;

export const diffFooter = (canQuitBack: boolean): string =>
  `d together/before/after · ←↑↓→/hjkl pan · ${canQuitBack ? "q/esc back" : "q/esc quit"}`;

const KEYS: Record<string, DiffAction> = {
  d: { type: "mode" },
  q: { type: "quit" },
  h: { type: "pan", dx: -PAN_STEP_X, dy: 0 },
  l: { type: "pan", dx: PAN_STEP_X, dy: 0 },
  k: { type: "pan", dx: 0, dy: -PAN_STEP_Y },
  j: { type: "pan", dx: 0, dy: PAN_STEP_Y },
};

export const diffAction = (input: string, key: DiffKey): DiffAction => {
  if (key.escape) return { type: "quit" };
  if (key.leftArrow) return KEYS.h!;
  if (key.rightArrow) return KEYS.l!;
  if (key.upArrow) return KEYS.k!;
  if (key.downArrow) return KEYS.j!;
  return Object.hasOwn(KEYS, input.toLowerCase()) ? KEYS[input.toLowerCase()]! : { type: "none" };
};
