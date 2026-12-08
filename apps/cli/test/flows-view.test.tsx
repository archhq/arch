import { afterEach, describe, expect, it } from "vitest";
import { flowsAction, flowsFooter } from "@/features/flows/lib/flows-keymap.ts";
import { initialFlowsState, reduceFlows } from "@/features/flows/model/flows-state.ts";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import { FlowsView } from "@/views/flows/flows-view.tsx";
import { ViewerView } from "@/views/viewer/viewer-view.tsx";
import { renderAt, trimFrame } from "./render-at.tsx";
import { until } from "./until.ts";
import { pokerView } from "./view-fixture.ts";

const mounted: (() => void)[] = [];
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount();
});

const mountFlows = () => {
  const opened: EditorTarget[] = [];
  const events: string[] = [];
  const view = renderAt(
    <FlowsView
      graph={pokerView().graph}
      onOpen={(target) => opened.push(target)}
      onGraph={() => events.push("graph")}
      onQuit={() => events.push("quit")}
    />,
    100,
    30,
  );
  mounted.push(view.unmount);
  return { view, opened, events };
};

describe("FlowsView", () => {
  it("draws the flow as a sequence diagram and warns on a step with no edge or event", async () => {
    const { view } = mountFlows();
    const frame = await until(view.lastFrame, "q quit");

    expect(`\n${trimFrame(frame)}`).toMatchInlineSnapshot(`
      "
      arch view · flows · playerAction (1/1) · 4/5 steps backed
       client                  ws                session         poker
          │                     │                   │              │
          │ act(tableId, move)  │                   │              │
          │────────────────────▶│                   │              │     ⚙ runtime
          │                     │ act               │              │
          │                     │╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌▶│              │     ! no edge
          │                     │                   │ act          │
          │                     │                   │─────────────▶│     ≡ edge · GameEngine
          │                     │                   │ turnChanged  │
          │                     │                   │◀─────────────│     ≡ edge · GameEngine
          │                     │ broadcast(state)  │              │
          │                     │◀──────────────────│              │     ◆ Realtime
          │                     │                   │              │












      ────────────────────────────────────────────────────────────────────────────────────────────────────
      1. client → ws: act(tableId, move)
        ⚙ runtime: client is not a module: a runtime step, nothing to check in the code
      ←→/hl flow · ↑↓/jk step · enter evidence · g graph · q quit"
    `);
  });

  it("moves through the steps and opens the evidence of a backed step", async () => {
    const { view, opened, events } = mountFlows();
    await until(view.lastFrame, "q quit");

    view.stdin.write("j");
    await until(view.lastFrame, "2. ws → session: act");
    view.stdin.write("j");
    await until(view.lastFrame, "3. session → poker: act");
    view.stdin.write("\r");
    await until(view.lastFrame, "enter open in $EDITOR");
    view.stdin.write("\r");
    await until(() => (opened.length > 0 ? "opened" : ""), "opened");
    view.stdin.write("\u001B");
    await until(view.lastFrame, "g graph");
    view.stdin.write("g");
    view.stdin.write("q");
    await until(() => events.join(","), "graph,quit");

    expect(opened).toEqual([{ file: "src/app/session/session.ts", line: 1 }]);
  });
});

describe("ViewerView", () => {
  it("switches from the graph to the flows with f and back with g, keeping the selection", async () => {
    const { graph, layout, cells } = pokerView();
    const view = renderAt(
      <ViewerView
        graph={graph}
        layout={layout}
        cells={cells}
        specSource=""
        initial={{ screen: "graph" }}
        onOpen={() => {}}
        onQuit={() => {}}
      />,
      120,
      30,
    );
    mounted.push(view.unmount);
    await until(view.lastFrame, "f flows");

    view.stdin.write("k");
    await until(view.lastFrame, "lobby · application");
    view.stdin.write("f");
    await until(view.lastFrame, "playerAction (1/1)");
    view.stdin.write("g");
    const frame = await until(view.lastFrame, "f flows");

    expect(frame).toContain("lobby · application");
  });
});

describe("flows keys and state", () => {
  it("maps keys and keeps the step and cursor in range", () => {
    const keys = { hasRules: true };
    const context = { flows: 2, steps: () => 3, targets: 2 };

    expect(flowsAction("steps", "L", {}, keys)).toEqual({ type: "flow", by: 1 });
    expect(flowsAction("steps", "", { leftArrow: true }, keys)).toEqual({ type: "flow", by: -1 });
    expect(flowsAction("steps", "", { upArrow: true }, keys)).toEqual({ type: "step", by: -1 });
    expect(flowsAction("steps", "r", {}, keys)).toEqual({ type: "rules" });
    expect(flowsAction("steps", "r", {}, { hasRules: false })).toEqual({ type: "none" });
    expect(flowsAction("steps", "", { escape: true }, keys)).toEqual({ type: "quit" });
    expect(flowsAction("evidence", "", { backspace: true }, keys)).toEqual({ type: "back" });
    expect(flowsAction("evidence", "k", {}, keys)).toEqual({ type: "cursor", by: -1 });
    expect(flowsAction("evidence", "q", {}, keys)).toEqual({ type: "quit" });
    expect(flowsAction("evidence", "x", {}, keys)).toEqual({ type: "none" });
    expect(flowsFooter("steps", keys)).toContain("r rules");

    let state = initialFlowsState();
    state = reduceFlows(state, { type: "flow", by: -1 }, context);
    expect(state.flow).toBe(1);
    state = reduceFlows(state, { type: "step", by: 9 }, context);
    expect(state.step).toBe(2);
    state = reduceFlows(state, { type: "evidence" }, context);
    state = reduceFlows(state, { type: "cursor", by: -4 }, context);
    expect(state).toMatchObject({ mode: "evidence", cursor: 0 });
    expect(reduceFlows(state, { type: "back" }, context).mode).toBe("steps");
    expect(
      reduceFlows(initialFlowsState(), { type: "evidence" }, { ...context, targets: 0 }).mode,
    ).toBe("steps");
    expect(reduceFlows(state, { type: "quit" }, context)).toBe(state);
  });
});
