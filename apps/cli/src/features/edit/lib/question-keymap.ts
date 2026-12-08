import type { QuestionAction } from "../model/question-state.ts";

export type QuestionKey = {
  upArrow?: boolean;
  downArrow?: boolean;
  escape?: boolean;
  return?: boolean;
  backspace?: boolean;
  delete?: boolean;
  ctrl?: boolean;
  meta?: boolean;
};

export const questionFooter = (hasOptions: boolean): string =>
  hasOptions
    ? "↑↓ choose · or type your own answer · enter answer · esc let the agent decide"
    : "type your answer · enter answer · esc let the agent decide";

export const questionAction = (input: string, key: QuestionKey): QuestionAction => {
  if (key.escape) return { type: "skip" };
  if (key.return) return { type: "answer" };
  if (key.upArrow) return { type: "move", by: -1 };
  if (key.downArrow) return { type: "move", by: 1 };
  if (key.backspace || key.delete) return { type: "erase" };
  if (key.ctrl || key.meta || input === "") return { type: "none" };
  return { type: "type", text: input };
};
