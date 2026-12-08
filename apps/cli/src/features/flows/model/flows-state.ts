export type FlowsMode = "steps" | "evidence";

export type FlowsState = { flow: number; step: number; mode: FlowsMode; cursor: number };

export type FlowsAction =
  | { type: "flow"; by: number }
  | { type: "step"; by: number }
  | { type: "evidence" }
  | { type: "cursor"; by: number }
  | { type: "open" }
  | { type: "back" }
  | { type: "graph" }
  | { type: "rules" }
  | { type: "quit" }
  | { type: "none" };

export const initialFlowsState = (flow = 0): FlowsState => ({
  flow,
  step: 0,
  mode: "steps",
  cursor: 0,
});

export type FlowsContext = { flows: number; steps: (flow: number) => number; targets: number };

const clamp = (value: number, count: number): number =>
  Math.min(Math.max(0, count - 1), Math.max(0, value));

const REDUCERS: Partial<
  Record<
    FlowsAction["type"],
    (state: FlowsState, action: FlowsAction, context: FlowsContext) => FlowsState
  >
> = {
  flow: (state, action, context) => {
    const by = action.type === "flow" ? action.by : 0;
    const flow = (state.flow + by + context.flows) % Math.max(1, context.flows);
    return { ...state, flow, step: 0, mode: "steps", cursor: 0 };
  },
  step: (state, action, context) =>
    action.type === "step"
      ? { ...state, step: clamp(state.step + action.by, context.steps(state.flow)), cursor: 0 }
      : state,
  evidence: (state, _action, context) =>
    context.targets > 0 ? { ...state, mode: "evidence", cursor: 0 } : state,
  cursor: (state, action, context) =>
    action.type === "cursor"
      ? { ...state, cursor: clamp(state.cursor + action.by, context.targets) }
      : state,
  back: (state) => ({ ...state, mode: "steps" }),
};

export const reduceFlows = (
  state: FlowsState,
  action: FlowsAction,
  context: FlowsContext,
): FlowsState =>
  Object.hasOwn(REDUCERS, action.type) ? REDUCERS[action.type]!(state, action, context) : state;
