import type { Box } from "@arch/graph";
import { type Heading, neighborOf, stepInList } from "../lib/neighbor.ts";
import { type Size, followViewport } from "../lib/viewport.ts";
import type { GraphAction, GraphState } from "./graph-state.ts";

export type GraphContext = {
  boxes: readonly Box[];
  order: readonly string[];
  isNarrow: boolean;
  targets: number;
  view: Size;
  total: Size;
};

const select = (state: GraphState, name: string, context: GraphContext): GraphState => ({
  ...state,
  selected: name,
  cursor: 0,
  offset: followViewport(
    state.offset,
    context.boxes.find((box) => box.name === name),
    context.view,
    context.total,
  ),
});

const move = (state: GraphState, heading: Heading, context: GraphContext): GraphState =>
  select(
    state,
    context.isNarrow
      ? stepInList(context.order, state.selected, heading)
      : neighborOf(context.boxes, state.selected, heading),
    context,
  );

const jump = (state: GraphState, context: GraphContext): GraphState => {
  const query = state.query.trim().toLowerCase();
  const found = context.order.find((name) => name.toLowerCase().includes(query));
  const back = { ...state, mode: "map" as const, query: "" };
  return found === undefined || query === "" ? back : select(back, found, context);
};

type Reducer = (state: GraphState, action: GraphAction, context: GraphContext) => GraphState;

const REDUCERS: Partial<Record<GraphAction["type"], Reducer>> = {
  move: (state, action, context) =>
    action.type === "move" ? move(state, action.heading, context) : state,
  evidence: (state, _action, context) =>
    context.targets > 0 ? { ...state, mode: "evidence", cursor: 0 } : state,
  cursor: (state, action, context) =>
    action.type === "cursor"
      ? { ...state, cursor: Math.min(context.targets - 1, Math.max(0, state.cursor + action.by)) }
      : state,
  back: (state) => ({ ...state, mode: "map", query: "" }),
  ask: (state, action) =>
    action.type === "ask" ? { ...state, mode: "command", command: action.key, query: "" } : state,
  search: (state) => ({ ...state, mode: "search", query: "" }),
  type: (state, action) =>
    action.type === "type" ? { ...state, query: state.query + action.text } : state,
  erase: (state) => ({ ...state, query: state.query.slice(0, -1) }),
  jump: (state, _action, context) => jump(state, context),
  help: (state) => ({ ...state, mode: "help" }),
};

export const reduceGraph: Reducer = (state, action, context) =>
  Object.hasOwn(REDUCERS, action.type) ? REDUCERS[action.type]!(state, action, context) : state;
