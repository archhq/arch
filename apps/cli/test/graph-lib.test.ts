import { layerGroups } from "@/features/graph/lib/layer-groups.ts";
import { readFacts } from "@arch/facts";
import { describe, expect, it } from "vitest";
import { graphAction, graphFooter, graphHelp } from "@/features/graph/lib/graph-keymap.ts";
import { neighborOf, stepInList } from "@/features/graph/lib/neighbor.ts";
import { modulePanelRows } from "@/features/graph/lib/module-panel-rows.ts";
import { viewNotice } from "@/features/graph/lib/view-notice.ts";
import { followViewport } from "@/features/graph/lib/viewport.ts";
import { type GraphState, initialGraphState } from "@/features/graph/model/graph-state.ts";
import { type GraphContext, reduceGraph } from "@/features/graph/model/reduce-graph.ts";
import { windowAround } from "@/shared/lib/window-around.ts";
import { pokerView } from "./view-fixture.ts";

const { graph, layout } = pokerView();
const context: GraphContext = {
  boxes: layout.boxes,
  groups: layerGroups(graph).map((group) => group.nodes),
  order: ["storage", "ws", "discord", "lobby", "session", "poker"],
  isNarrow: false,
  targets: 2,
  view: { width: 40, height: 10 },
  total: { width: layout.width, height: layout.height },
};

describe("neighborOf and stepInList", () => {
  it("moves within a band and to the nearest box of the next band", () => {
    expect(neighborOf(layout.boxes, "lobby", "right")).toBe("session");
    expect(neighborOf(layout.boxes, "lobby", "left")).toBe("lobby");
    expect(neighborOf(layout.boxes, "poker", "up")).toBe("lobby");
    expect(neighborOf(layout.boxes, "storage", "up")).toBe("storage");
    expect(neighborOf(layout.boxes, "ghost", "up")).toBe("ghost");
    expect(stepInList(["a", "b"], "a", "down")).toBe("b");
    expect(stepInList(["a", "b"], "a", "left")).toBe("a");
  });
});

describe("followViewport", () => {
  it("keeps the box in view with a margin and never scrolls past the edges", () => {
    const box = { name: "x", layer: "l", x: 50, y: 20, w: 9, h: 3 };

    expect(
      followViewport({ x: 0, y: 0 }, box, { width: 40, height: 10 }, { width: 100, height: 30 }),
    ).toEqual({ x: 21, y: 15 });
    expect(
      followViewport({ x: 21, y: 15 }, box, { width: 40, height: 10 }, { width: 100, height: 30 }),
    ).toEqual({ x: 21, y: 15 });
    expect(
      followViewport({ x: 60, y: 25 }, box, { width: 40, height: 10 }, { width: 100, height: 30 }),
    ).toEqual({ x: 48, y: 18 });
    expect(
      followViewport({ x: 5, y: 5 }, box, { width: 8, height: 2 }, { width: 100, height: 30 }),
    ).toEqual({ x: 48, y: 18 });
    expect(
      followViewport(
        { x: 5, y: 5 },
        undefined,
        { width: 8, height: 2 },
        { width: 100, height: 30 },
      ),
    ).toEqual({ x: 0, y: 0 });
  });
});

describe("reduceGraph", () => {
  it("moves, opens the evidence list, searches and returns", () => {
    let state = initialGraphState("poker");
    state = reduceGraph(state, { type: "move", heading: "up" }, context);
    expect(state.selected).toBe("lobby");
    state = reduceGraph(state, { type: "evidence" }, context);
    expect(state.mode).toBe("evidence");
    state = reduceGraph(state, { type: "cursor", by: 5 }, context);
    expect(state.cursor).toBe(1);
    state = reduceGraph(state, { type: "back" }, context);
    state = reduceGraph(state, { type: "search" }, context);
    state = reduceGraph(state, { type: "type", text: "zz" }, context);
    state = reduceGraph(state, { type: "erase" }, context);
    state = reduceGraph(state, { type: "jump" }, context);
    expect(state).toMatchObject({ mode: "map", selected: "lobby" });
    state = reduceGraph({ ...state, query: "WS" }, { type: "jump" }, context);
    expect(state.selected).toBe("ws");
    expect(reduceGraph(state, { type: "evidence" }, { ...context, targets: 0 }).mode).toBe("map");
    expect(reduceGraph(state, { type: "help" }, context).mode).toBe("help");
    expect(reduceGraph(state, { type: "quit" }, context)).toBe(state);
  });

  it("walks the list in narrow mode", () => {
    expect(
      reduceGraph(
        initialGraphState("poker"),
        { type: "move", heading: "up" },
        { ...context, isNarrow: true },
      ).selected,
    ).toBe("session");
  });
});

describe("graphAction", () => {
  const screens = { hasFlows: true, hasRules: true };

  it("binds the same actions to arrows and h j k l, case-insensitively", () => {
    expect(graphAction("map", "K", {}, screens)).toEqual({ type: "move", heading: "up" });
    expect(graphAction("map", "", { leftArrow: true }, screens)).toEqual({
      type: "move",
      heading: "left",
    });
    expect(graphAction("map", "", { rightArrow: true }, screens)).toEqual({
      type: "move",
      heading: "right",
    });
    expect(graphAction("map", "j", {}, screens)).toEqual({ type: "move", heading: "down" });
    expect(graphAction("map", "F", {}, screens)).toEqual({ type: "flows" });
    expect(graphAction("map", "r", {}, { hasFlows: false, hasRules: false })).toEqual({
      type: "none",
    });
    expect(graphAction("map", "", { escape: true }, screens)).toEqual({ type: "ascend" });
    expect(graphAction("evidence", "", { upArrow: true }, screens)).toEqual({
      type: "cursor",
      by: -1,
    });
    expect(graphAction("evidence", "q", {}, screens)).toEqual({ type: "quit" });
    expect(graphAction("evidence", "x", {}, screens)).toEqual({ type: "none" });
    expect(graphAction("search", "A", {}, screens)).toEqual({ type: "type", text: "A" });
    expect(graphAction("search", "", { backspace: true }, screens)).toEqual({ type: "erase" });
    expect(graphAction("search", "c", { ctrl: true }, screens)).toEqual({ type: "none" });
    expect(graphAction("help", "x", {}, screens)).toEqual({ type: "none" });
  });

  it("lists in the footer and help exactly the screens it binds", () => {
    expect(graphFooter("map", screens)).toContain("f flows · r rules");
    expect(graphFooter("map", { hasFlows: false, hasRules: false })).not.toContain("flows");
    expect(graphHelp(screens).join("\n")).toContain("violations grouped by rule");
  });
});

describe("modulePanelRows", () => {
  it("shows contracts as confirmed or without an edge yet", () => {
    const texts = modulePanelRows(graph, "session").map((row) => row.text);

    expect(texts).toContain("  consumes GameEngine  ✓ confirmed");
    expect(texts).toContain("  consumes Realtime  no edge yet");
    expect(texts).toContain("  → ws  no edge in the code yet");
    expect(modulePanelRows(graph, "ghost")).toEqual([]);
  });

  it("does not judge contracts without facts", () => {
    const texts = modulePanelRows(pokerView(null).graph, "session").map((row) => row.text);

    expect(texts).toContain("  consumes Realtime");
    expect(texts).toContain("  → ws  via Realtime");
  });
});

describe("viewNotice and windowAround", () => {
  it("explains missing, invalid and stale facts", () => {
    expect(viewNotice({ kind: "missing" }, undefined)).toContain("No arch/facts.json yet");
    expect(viewNotice(readFacts("/nonexistent/facts.json"), undefined)).toContain(
      "No arch/facts.json",
    );
    expect(viewNotice({ kind: "invalid", message: "bad" }, undefined)).toContain("invalid (bad)");
    expect(
      viewNotice(
        { kind: "ok", facts: { version: 1, files: {}, edges: [] } },
        { changed: ["a"], added: [], deleted: ["b"], isStale: true },
      ),
    ).toBe("Facts are stale for 2 files; run arch scan for the current code.");
    expect(
      viewNotice(
        { kind: "ok", facts: { version: 1, files: {}, edges: [] } },
        { changed: [], added: [], deleted: [], isStale: false },
      ),
    ).toBeUndefined();
  });

  it("centres a window on an index", () => {
    expect(windowAround([1, 2, 3, 4, 5], 4, 2)).toEqual([4, 5]);
    expect(windowAround([1, 2, 3, 4, 5], 0, 2)).toEqual([1, 2]);
    expect(windowAround([1, 2, 3, 4, 5], 2, 3)).toEqual([2, 3, 4]);
  });
});

describe("zoom", () => {
  const at = (selected: string, scope: GraphState["scope"]): GraphState => ({
    ...initialGraphState(selected),
    scope,
  });

  it("goes from the map to the layer, to the module, to its evidence, and esc steps back out", () => {
    let state = initialGraphState("lobby");
    state = reduceGraph(state, { type: "descend" }, context);
    expect(state.scope).toBe("layer");

    state = reduceGraph(state, { type: "descend" }, context);
    expect(state.scope).toBe("module");

    state = reduceGraph(state, { type: "descend" }, context);
    expect(state.mode).toBe("evidence");
    expect(reduceGraph(state, { type: "back" }, context)).toMatchObject({
      mode: "map",
      scope: "module",
    });

    state = reduceGraph({ ...state, mode: "map" }, { type: "ascend" }, context);
    expect(state.scope).toBe("layer");
    state = reduceGraph(state, { type: "ascend" }, context);
    expect(state.scope).toBe("map");
    expect(reduceGraph(state, { type: "ascend" }, context).scope).toBe("map");
  });

  it("focuses the neighbouring layer on [ and ], starting at its first module", () => {
    const down = reduceGraph(initialGraphState("lobby"), { type: "layer", by: 1 }, context);
    const up = reduceGraph(at("lobby", "module"), { type: "layer", by: -1 }, context);

    expect(down).toMatchObject({ selected: "poker", scope: "layer" });
    expect(up).toMatchObject({ selected: "ws", scope: "layer" });
  });

  it("stops at the first and the last layer", () => {
    const first = reduceGraph(at("storage", "layer"), { type: "layer", by: -1 }, context);
    const last = reduceGraph(at("poker", "layer"), { type: "layer", by: 1 }, context);

    expect([first.selected, last.selected]).toEqual(["storage", "poker"]);
  });

  it("only jumps in a narrow screen, where the list shows every layer, and enter shows evidence", () => {
    const narrow = { ...context, isNarrow: true };

    const next = reduceGraph(initialGraphState("storage"), { type: "layer", by: 1 }, narrow);
    const entered = reduceGraph(initialGraphState("storage"), { type: "descend" }, narrow);

    expect(next).toMatchObject({ selected: "ws", mode: "map" });
    expect(entered.mode).toBe("evidence");
  });
});
