import { useInput } from "@/shared/hooks/use-input.ts";
import { type EditReviewAction, editReviewAction } from "../lib/edit-review-keymap.ts";
import type { EditReviewMode } from "../model/edit-decision.ts";

export const useEditReviewKeys = (
  mode: EditReviewMode,
  onAction: (action: EditReviewAction) => void,
): void => {
  useInput((input, key) => onAction(editReviewAction(mode, input, key)));
};
