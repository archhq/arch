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
  tab?: boolean;
  shift?: boolean;
  ctrl?: boolean;
  meta?: boolean;
};

export type GraphCommand = {
  key: string;
  label: string;
  help: string;
  asks?: string;
  isInFooter?: boolean;
};

export type GraphKeys = {
  hasFlows: boolean;
  hasRules: boolean;
  commands?: readonly GraphCommand[];
  quitLabel?: string;
};

const NONE: GraphAction = { type: "none" };

const arrowHeading = (key: KeyInfo, input: string): GraphAction | undefined => {
  if (key.upArrow || input === "k") return { type: "move", heading: "up" };
  if (key.downArrow || input === "j") return { type: "move", heading: "down" };
  if (key.leftArrow || input === "h") return { type: "move", heading: "left" };
  if (key.rightArrow || input === "l") return { type: "move", heading: "right" };
  return undefined;
};

const commandKeys = (keys: GraphKeys): Record<string, GraphAction> =>
  Object.fromEntries(
    (keys.commands ?? []).map((command) => [
      command.key,
      { type: command.asks === undefined ? "command" : "ask", key: command.key },
    ]),
  );

const mapAction = (input: string, key: KeyInfo, keys: GraphKeys): GraphAction => {
  if (key.escape) return keys.commands ? NONE : { type: "quit" };
  if (key.tab) return { type: "layer", by: key.shift ? -1 : 1 };
  if (key.return) return { type: "evidence" };
  const move = arrowHeading(key, input);
  if (move) return move;
  if (key.ctrl || key.meta) return NONE;
  const letters: Record<string, GraphAction> = {
    ...commandKeys(keys),
    "/": { type: "search" },
    "?": { type: "help" },
    "[": { type: "layer", by: -1 },
    "]": { type: "layer", by: 1 },
    q: { type: "quit" },
    ...(keys.hasFlows ? { f: { type: "flows" } } : {}),
    ...(keys.hasRules ? { r: { type: "rules" } } : {}),
  };
  return Object.hasOwn(letters, input) ? letters[input]! : NONE;
};

const layerModeAction = (input: string, key: KeyInfo, keys: GraphKeys): GraphAction =>
  key.escape ? { type: "overview" } : mapAction(input, key, keys);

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

const commandAction = (input: string, key: KeyInfo): GraphAction =>
  key.return ? { type: "send" } : searchAction(input, key);

const helpAction = (input: string, key: KeyInfo): GraphAction =>
  key.escape || key.return || input === "?" || input === "q" ? { type: "back" } : NONE;

const MODES: Record<GraphMode, (input: string, key: KeyInfo, keys: GraphKeys) => GraphAction> = {
  map: mapAction,
  layer: layerModeAction,
  evidence: evidenceAction,
  search: searchAction,
  help: helpAction,
  command: commandAction,
};

export const isTyping = (mode: GraphMode): boolean => mode === "search" || mode === "command";

export const graphAction = (
  mode: GraphMode,
  input: string,
  key: KeyInfo,
  keys: GraphKeys,
): GraphAction => MODES[mode](isTyping(mode) ? input : input.toLowerCase(), key, keys);

const mapFooter = (keys: GraphKeys, screens: readonly string[]): string => {
  const quit = `q ${keys.quitLabel ?? "quit"}`;
  if (!keys.commands) {
    return ["←↑↓→ move", "enter evidence", "[ ] layer", ...screens, "? help", quit].join(" · ");
  }
  const shown = keys.commands
    .filter((command) => command.isInFooter)
    .map((command) => `${command.key} ${command.label}`);
  return [...shown, ...screens, "[ ] layers", "? all keys", quit].join(" · ");
};

const layerFooter = (keys: GraphKeys, screens: readonly string[]): string => {
  const quit = `q ${keys.quitLabel ?? "quit"}`;
  if (!keys.commands) {
    return [
      "↑↓ module",
      "[ ] layer",
      "enter evidence",
      "esc overview",
      ...screens,
      "? help",
      quit,
    ].join(" · ");
  }
  const shown = keys.commands
    .filter((command) => command.isInFooter)
    .map((command) => `${command.key} ${command.label}`);
  return [...shown, "[ ] layer", "esc overview", "? all keys", quit].join(" · ");
};

export const graphFooter = (mode: GraphMode, keys: GraphKeys): string => {
  const screens = [...(keys.hasFlows ? ["f flows"] : []), ...(keys.hasRules ? ["r rules"] : [])];
  const footers: Record<GraphMode, string> = {
    map: mapFooter(keys, screens),
    layer: layerFooter(keys, screens),
    evidence: "↑↓/jk choose · enter open in $EDITOR · esc back · q quit",
    search: "type a module name · enter jump · esc cancel",
    help: "esc/? close",
    command: "enter send · esc cancel",
  };
  return footers[mode];
};

export const graphHelp = (keys: GraphKeys): string[] => [
  "←↑↓→ or h j k l   move between modules; the view follows the selection",
  "[ ] or tab        focus a layer: its modules in detail, the other layers folded",
  "  ↑↓ in a layer   next or previous module; esc back to the overview",
  "enter             show the evidence of the selected module",
  "  ↑↓ then enter   open the cited line in $VISUAL or $EDITOR",
  ...(keys.hasFlows ? ["f                 flows as sequence diagrams"] : []),
  ...(keys.hasRules ? ["r                 violations grouped by rule"] : []),
  ...(keys.commands ?? []).map((command) => `${command.key.padEnd(18)}${command.help}`),
  "/                 search a module by name",
  "?                 this help",
  keys.commands ? `q                 ${keys.quitLabel ?? "quit"}` : "q or esc          quit",
  "",
  "lines: blue contract · red dashed violation · gray dashed no edge yet · magenta not declared",
];
