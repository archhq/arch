export type MigrateMode = "run" | "question" | "hint" | "goal";

export type MigrateKey = {
  escape?: boolean;
  return?: boolean;
  backspace?: boolean;
  delete?: boolean;
  ctrl?: boolean;
  meta?: boolean;
};

export type MigrateKeyAction =
  | { type: "pause" }
  | { type: "log" }
  | { type: "gate" }
  | { type: "stop-after" }
  | { type: "quit" }
  | { type: "retry" }
  | { type: "ask-hint" }
  | { type: "ask-goal" }
  | { type: "skip" }
  | { type: "stop" }
  | { type: "type"; text: string }
  | { type: "erase" }
  | { type: "send" }
  | { type: "back" }
  | { type: "none" };

export const RUN_FOOTER = "p pause · l log · d gate details · s stop after task · q quit";
export const QUESTION_FOOTER =
  "r retry · h retry with a hint · c change the goal · k skip · s stop";
export const HINT_FOOTER = "type a hint for the agent · enter send · esc back";
export const GOAL_FOOTER = "type the new goal for the task · enter send · esc back";

const NONE: MigrateKeyAction = { type: "none" };

const RUN_KEYS: Record<string, MigrateKeyAction> = {
  p: { type: "pause" },
  l: { type: "log" },
  d: { type: "gate" },
  s: { type: "stop-after" },
  q: { type: "quit" },
};

const QUESTION_KEYS: Record<string, MigrateKeyAction> = {
  r: { type: "retry" },
  h: { type: "ask-hint" },
  c: { type: "ask-goal" },
  k: { type: "skip" },
  s: { type: "stop" },
  l: { type: "log" },
  q: { type: "quit" },
};

const lookup = (keys: Record<string, MigrateKeyAction>, input: string): MigrateKeyAction =>
  Object.hasOwn(keys, input.toLowerCase()) ? keys[input.toLowerCase()]! : NONE;

const typing = (input: string, key: MigrateKey): MigrateKeyAction => {
  if (key.escape) return { type: "back" };
  if (key.return) return { type: "send" };
  if (key.backspace || key.delete) return { type: "erase" };
  if (key.ctrl || key.meta || input === "") return NONE;
  return { type: "type", text: input };
};

export const migrateKeyAction = (
  mode: MigrateMode,
  input: string,
  key: MigrateKey,
): MigrateKeyAction => {
  if (mode === "hint" || mode === "goal") return typing(input, key);
  if (key.escape) return NONE;
  return lookup(mode === "run" ? RUN_KEYS : QUESTION_KEYS, input);
};

export const footerFor = (mode: MigrateMode): string =>
  mode === "run"
    ? RUN_FOOTER
    : mode === "question"
      ? QUESTION_FOOTER
      : mode === "hint"
        ? HINT_FOOTER
        : GOAL_FOOTER;
