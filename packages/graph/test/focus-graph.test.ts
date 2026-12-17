import { describe, expect, it } from "vitest";
import { buildGraph, focusGraph, gridToText, layoutGraph, paintLayout } from "../src/index.ts";
import { factsOf, pokerEdges, pokerSpec, violationEdge } from "./fixtures.ts";
import { checkRules } from "@arch/rules";

const graph = buildGraph({
  spec: pokerSpec,
  result: checkRules({
    spec: pokerSpec,
    facts: factsOf([...pokerEdges, violationEdge]),
    unmapped: "warn",
  }),
});

describe("focusGraph", () => {
  it("keeps a layer's modules in detail and the modules they touch as context", () => {
    const focused = focusGraph(graph, { layer: "application" });

    expect(focused.nodes.filter((node) => !node.isContext).map((node) => node.name)).toEqual([
      "lobby",
      "session",
    ]);
    expect(focused.nodes.filter((node) => node.isContext).map((node) => node.name)).toEqual([
      "poker",
      "ws",
      "storage",
    ]);
    expect(focused.nodes.find((node) => node.name === "lobby")?.detail).toEqual([
      "src/app/lobby",
      "1 file · uses 2 · used by 0",
      "consumes GameEngine, TableRepo",
    ]);
    expect(
      focused.edges.every((edge) =>
        ["lobby", "session"].some((name) => edge.from === name || edge.to === name),
      ),
    ).toBe(true);
  });

  it("centres a module with the modules that use it and those it uses, and lists what it breaks", () => {
    const focused = focusGraph(graph, { module: "poker" });

    expect(focused.nodes.map((node) => node.name).sort()).toEqual([
      "lobby",
      "poker",
      "session",
      "storage",
    ]);
    expect(focused.nodes.find((node) => node.name === "poker")?.detail).toContain(
      "✗ domain-pure, layers, via-contracts",
    );
  });

  it("lays the detail out inside the box, so the box grows with it", () => {
    const focused = focusGraph(graph, { module: "poker" });
    const layout = layoutGraph(focused);

    const text = gridToText(paintLayout(layout, focused));

    expect(layout.boxes.find((box) => box.name === "poker")?.h).toBe(7);
    expect(layout.boxes.find((box) => box.name === "lobby")?.h).toBe(3);
    expect(text).toContain("│ provides GameEngine");
  });
});
