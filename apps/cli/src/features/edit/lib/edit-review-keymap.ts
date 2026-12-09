import type { EditReviewMode } from "../model/edit-decision.ts";

export type EditReviewKey = {
  upArrow?: boolean;
  downArrow?: boolean;
  escape?: boolean;
  return?: boolean;
  backspace?: boolean;
  delete?: boolean;
  ctrl?: boolean;
  meta?: boolean;
};

export type EditReviewAction =
  | { type: "apply" }
  | { type: "migrate" }
  | { type: "diff" }
  | { type: "change" }
  | { type: "discard" }
  | { type: "scroll"; by: number }
  | { type: "type"; text: string }
  | { type: "erase" }
  | { type: "send" }
  | { type: "back" }
  | { type: "none" };

export const EDIT_REVIEW_FOOTER =
  "a apply · m approve & migrate · d diff · c change · ↑↓/jk scroll · q/esc discard";
export const EDIT_FEEDBACK_FOOTER = "type what to change · enter send · esc back";

const REVIEW_KEYS: Record<string, EditReviewAction> = {
  a: { type: "apply" },
  m: { type: "migrate" },
  d: { type: "diff" },
  c: { type: "change" },
  q: { type: "discard" },
  j: { type: "scroll", by: 1 },
  k: { type: "scroll", by: -1 },
};

const NONE: EditReviewAction = { type: "none" };

const reviewAction = (input: string, key: EditReviewKey): EditReviewAction => {
  if (key.escape) return { type: "discard" };
  if (key.downArrow) return { type: "scroll", by: 1 };
  if (key.upArrow) return { type: "scroll", by: -1 };
  return Object.hasOwn(REVIEW_KEYS, input.toLowerCase()) ? REVIEW_KEYS[input.toLowerCase()]! : NONE;
};

const feedbackAction = (input: string, key: EditReviewKey): EditReviewAction => {
  if (key.escape) return { type: "back" };
  if (key.return) return { type: "send" };
  if (key.backspace || key.delete) return { type: "erase" };
  if (key.ctrl || key.meta || input === "") return NONE;
  return { type: "type", text: input };
};

export const editReviewAction = (
  mode: EditReviewMode,
  input: string,
  key: EditReviewKey,
): EditReviewAction => (mode === "review" ? reviewAction(input, key) : feedbackAction(input, key));
