export type RulesState = { cursor: number };

export type RulesAction =
  | { type: "cursor"; by: number }
  | { type: "open" }
  | { type: "graph" }
  | { type: "flows" }
  | { type: "quit" }
  | { type: "none" };

export const initialRulesState = (): RulesState => ({ cursor: 0 });

export const reduceRules = (state: RulesState, action: RulesAction, targets: number): RulesState =>
  action.type === "cursor"
    ? { cursor: Math.min(Math.max(0, targets - 1), Math.max(0, state.cursor + action.by)) }
    : state;
