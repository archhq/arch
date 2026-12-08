import { useInput } from "ink";
import type { ReviewMode } from "../model/review-decision.ts";
import { type ReviewAction, reviewAction } from "../lib/review-keymap.ts";

export const useReviewKeys = (mode: ReviewMode, onAction: (action: ReviewAction) => void): void => {
  useInput((input, key) => onAction(reviewAction(mode, input, key)));
};
