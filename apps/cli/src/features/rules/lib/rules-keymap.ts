import type { RulesAction } from "../model/rules-state.ts";

export type RulesKey = {
  upArrow?: boolean;
  downArrow?: boolean;
  escape?: boolean;
  return?: boolean;
};
export type RulesKeys = { hasFlows: boolean };

const PAGE = 10;

export const rulesAction = (input: string, key: RulesKey, keys: RulesKeys): RulesAction => {
  const letter = input.toLowerCase();
  if (key.escape) return { type: "quit" };
  if (key.return) return { type: "open" };
  if (key.upArrow || letter === "k") return { type: "cursor", by: -1 };
  if (key.downArrow || letter === "j") return { type: "cursor", by: 1 };
  const letters: Record<string, RulesAction> = {
    " ": { type: "cursor", by: PAGE },
    g: { type: "graph" },
    q: { type: "quit" },
    ...(keys.hasFlows ? { f: { type: "flows" } } : {}),
  };
  return Object.hasOwn(letters, letter) ? letters[letter]! : { type: "none" };
};

export const rulesFooter = (keys: RulesKeys): string =>
  [
    "↑↓/jk choose",
    "space page",
    "enter open in $EDITOR",
    "g graph",
    ...(keys.hasFlows ? ["f flows"] : []),
    "q quit",
  ].join(" · ");
