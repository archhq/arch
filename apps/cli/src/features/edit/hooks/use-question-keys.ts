import { useInput } from "ink";
import { questionAction } from "../lib/question-keymap.ts";
import type { QuestionAction } from "../model/question-state.ts";

export const useQuestionKeys = (onAction: (action: QuestionAction) => void): void => {
  useInput((input, key) => onAction(questionAction(input, key)));
};
