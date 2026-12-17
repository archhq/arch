import type { Heading } from "../lib/neighbor.ts";
import type { Offset } from "../lib/viewport.ts";

export type GraphMode = "map" | "evidence" | "search" | "help" | "command";
export type GraphScope = "map" | "layer" | "module";

export type GraphState = {
  selected: string;
  mode: GraphMode;
  offset: Offset;
  cursor: number;
  query: string;
  command?: string;
  scope?: GraphScope;
};

export type GraphAction =
  | { type: "move"; heading: Heading }
  | { type: "evidence" }
  | { type: "cursor"; by: number }
  | { type: "open" }
  | { type: "back" }
  | { type: "layer"; by: number }
  | { type: "descend" }
  | { type: "ascend" }
  | { type: "search" }
  | { type: "type"; text: string }
  | { type: "erase" }
  | { type: "jump" }
  | { type: "help" }
  | { type: "flows" }
  | { type: "rules" }
  | { type: "command"; key: string }
  | { type: "ask"; key: string }
  | { type: "send" }
  | { type: "quit" }
  | { type: "none" };

export const initialGraphState = (selected: string): GraphState => ({
  selected,
  mode: "map",
  offset: { x: 0, y: 0 },
  cursor: 0,
  query: "",
});
