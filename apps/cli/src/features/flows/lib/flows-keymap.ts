import type { FlowsAction, FlowsMode } from "../model/flows-state.ts";

export type FlowsKey = {
  upArrow?: boolean;
  downArrow?: boolean;
  leftArrow?: boolean;
  rightArrow?: boolean;
  escape?: boolean;
  return?: boolean;
  backspace?: boolean;
};

export type FlowsKeys = { hasRules: boolean };

const NONE: FlowsAction = { type: "none" };

const stepsAction = (input: string, key: FlowsKey, keys: FlowsKeys): FlowsAction => {
  if (key.escape) return { type: "quit" };
  if (key.return) return { type: "evidence" };
  if (key.leftArrow || input === "h") return { type: "flow", by: -1 };
  if (key.rightArrow || input === "l") return { type: "flow", by: 1 };
  if (key.upArrow || input === "k") return { type: "step", by: -1 };
  if (key.downArrow || input === "j") return { type: "step", by: 1 };
  const letters: Record<string, FlowsAction> = {
    g: { type: "graph" },
    q: { type: "quit" },
    ...(keys.hasRules ? { r: { type: "rules" } } : {}),
  };
  return Object.hasOwn(letters, input) ? letters[input]! : NONE;
};

const evidenceAction = (input: string, key: FlowsKey): FlowsAction => {
  if (key.escape || key.backspace) return { type: "back" };
  if (key.return) return { type: "open" };
  if (key.upArrow || input === "k") return { type: "cursor", by: -1 };
  if (key.downArrow || input === "j") return { type: "cursor", by: 1 };
  if (input === "q") return { type: "quit" };
  return NONE;
};

export const flowsAction = (
  mode: FlowsMode,
  input: string,
  key: FlowsKey,
  keys: FlowsKeys,
): FlowsAction =>
  mode === "steps"
    ? stepsAction(input.toLowerCase(), key, keys)
    : evidenceAction(input.toLowerCase(), key);

export const flowsFooter = (mode: FlowsMode, keys: FlowsKeys): string =>
  mode === "steps"
    ? [
        "←→/hl flow",
        "↑↓/jk step",
        "enter evidence",
        "g graph",
        ...(keys.hasRules ? ["r rules"] : []),
        "q quit",
      ].join(" · ")
    : "↑↓/jk choose · enter open in $EDITOR · esc back · q quit";
