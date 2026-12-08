export type QuestionState = { selected: number; text: string };

export type QuestionAction =
  | { type: "move"; by: number }
  | { type: "type"; text: string }
  | { type: "erase" }
  | { type: "answer" }
  | { type: "skip" }
  | { type: "none" };

export const initialQuestionState: QuestionState = { selected: 0, text: "" };

/** The answer the current state gives: the typed text when there is any, else the chosen option. */
export const answerOf = (state: QuestionState, options: readonly string[]): string | undefined => {
  const typed = state.text.trim();
  if (typed !== "") return typed;
  return options[state.selected];
};

export const reduceQuestion = (
  state: QuestionState,
  action: QuestionAction,
  options: readonly string[],
): QuestionState => {
  if (action.type === "move" && options.length > 0)
    return { ...state, selected: (state.selected + action.by + options.length) % options.length };
  if (action.type === "type") return { ...state, text: state.text + action.text };
  if (action.type === "erase") return { ...state, text: state.text.slice(0, -1) };
  return state;
};
