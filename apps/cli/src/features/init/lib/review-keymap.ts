import type { ReviewMode } from "../model/review-decision.ts";

export type ReviewKey = {
  upArrow?: boolean;
  downArrow?: boolean;
  escape?: boolean;
  return?: boolean;
  backspace?: boolean;
  delete?: boolean;
  ctrl?: boolean;
  meta?: boolean;
};

export type ReviewAction =
  | { type: "write" }
  | { type: "refine" }
  | { type: "discard" }
  | { type: "scroll"; by: number }
  | { type: "type"; text: string }
  | { type: "erase" }
  | { type: "send" }
  | { type: "back" }
  | { type: "none" };

export const REVIEW_FOOTER =
  "a write arch/spec.js · r refine with a prompt · ↑↓/j k scroll · q/esc discard";
export const FEEDBACK_FOOTER = "type what to change · enter send · esc back";

const REVIEW_KEYS: Record<string, ReviewAction> = {
  a: { type: "write" },
  r: { type: "refine" },
  q: { type: "discard" },
  j: { type: "scroll", by: 1 },
  k: { type: "scroll", by: -1 },
};

const NONE: ReviewAction = { type: "none" };

const reviewModeAction = (input: string, key: ReviewKey): ReviewAction => {
  if (key.escape) return { type: "discard" };
  if (key.downArrow) return { type: "scroll", by: 1 };
  if (key.upArrow) return { type: "scroll", by: -1 };
  return REVIEW_KEYS[input.toLowerCase()] ?? NONE;
};

const feedbackModeAction = (input: string, key: ReviewKey): ReviewAction => {
  if (key.escape) return { type: "back" };
  if (key.return) return { type: "send" };
  if (key.backspace || key.delete) return { type: "erase" };
  if (key.ctrl || key.meta || input === "") return NONE;
  return { type: "type", text: input };
};

export const reviewAction = (mode: ReviewMode, input: string, key: ReviewKey): ReviewAction =>
  mode === "review" ? reviewModeAction(input, key) : feedbackModeAction(input, key);
