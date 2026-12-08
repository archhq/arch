import type { GraphAction, GraphMode } from "../model/graph-state.ts";

export type KeyInfo = {
  upArrow?: boolean;
  downArrow?: boolean;
  leftArrow?: boolean;
  rightArrow?: boolean;
  escape?: boolean;
  return?: boolean;
  backspace?: boolean;
  delete?: boolean;
  ctrl?: boolean;
  meta?: boolean;
};

export type GraphKeys = { hasFlows: boolean; hasRules: boolean };

const NONE: GraphAction = { type: "none" };

const arrowHeading = (key: KeyInfo, input: string): GraphAction | undefined => {
  if (key.upArrow || input === "k") return { type: "move", heading: "up" };
  if (key.downArrow || input === "j") return { type: "move", heading: "down" };
  if (key.leftArrow || input === "h") return { type: "move", heading: "left" };
  if (key.rightArrow || input === "l") return { type: "move", heading: "right" };
  return undefined;
};

const mapAction = (input: string, key: KeyInfo, keys: GraphKeys): GraphAction => {
  if (key.escape) return { type: "quit" };
  if (key.return) return { type: "evidence" };
  const move = arrowHeading(key, input);
  if (move) return move;
  const letters: Record<string, GraphAction> = {
    "/": { type: "search" },
    "?": { type: "help" },
    q: { type: "quit" },
    ...(keys.hasFlows ? { f: { type: "flows" } } : {}),
    ...(keys.hasRules ? { r: { type: "rules" } } : {}),
  };
  return Object.hasOwn(letters, input) ? letters[input]! : NONE;
};

const evidenceAction = (input: string, key: KeyInfo): GraphAction => {
  if (key.escape || key.backspace || key.delete) return { type: "back" };
  if (key.return) return { type: "open" };
  if (key.upArrow || input === "k") return { type: "cursor", by: -1 };
  if (key.downArrow || input === "j") return { type: "cursor", by: 1 };
  if (input === "q") return { type: "quit" };
  return NONE;
};

const searchAction = (input: string, key: KeyInfo): GraphAction => {
  if (key.escape) return { type: "back" };
  if (key.return) return { type: "jump" };
  if (key.backspace || key.delete) return { type: "erase" };
  if (key.ctrl || key.meta || input === "") return NONE;
  return { type: "type", text: input };
};

const helpAction = (input: string, key: KeyInfo): GraphAction =>
  key.escape || key.return || input === "?" || input === "q" ? { type: "back" } : NONE;

const MODES: Record<GraphMode, (input: string, key: KeyInfo, keys: GraphKeys) => GraphAction> = {
  map: mapAction,
  evidence: evidenceAction,
  search: searchAction,
  help: helpAction,
};

export const graphAction = (
  mode: GraphMode,
  input: string,
  key: KeyInfo,
  keys: GraphKeys,
): GraphAction => MODES[mode](mode === "search" ? input : input.toLowerCase(), key, keys);

export const graphFooter = (mode: GraphMode, keys: GraphKeys): string => {
  const screens = [...(keys.hasFlows ? ["f flows"] : []), ...(keys.hasRules ? ["r rules"] : [])];
  const footers: Record<GraphMode, string> = {
    map: ["←↑↓→/hjkl move", "enter evidence", ...screens, "/ search", "? help", "q quit"].join(
      " · ",
    ),
    evidence: "↑↓/jk choose · enter open in $EDITOR · esc back · q quit",
    search: "type a module name · enter jump · esc cancel",
    help: "esc/? close",
  };
  return footers[mode];
};

export const graphHelp = (keys: GraphKeys): string[] => [
  "←↑↓→ or h j k l   move between modules; the view follows the selection",
  "enter             show the evidence of the selected module",
  "  ↑↓ then enter   open the cited line in $VISUAL or $EDITOR",
  ...(keys.hasFlows ? ["f                 flows as sequence diagrams"] : []),
  ...(keys.hasRules ? ["r                 violations grouped by rule"] : []),
  "/                 search a module by name",
  "?                 this help",
  "q or esc          quit",
  "",
  "lines: blue contract · red dashed violation · gray dashed no edge yet · magenta not declared",
];
