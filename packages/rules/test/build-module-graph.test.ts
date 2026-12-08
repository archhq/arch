import { describe, expect, it } from "vitest";
import { moduleEdges } from "../src/index.ts";
import { factsOf, flatSpec, graphOf } from "./fixture.ts";

const spec = flatSpec(["a", "b"]);

describe("buildModuleGraph", () => {
  it("turns file edges into module edges and keeps every piece of evidence", () => {
    const graph = graphOf(
      spec,
      factsOf([
        { from: "src/a/1.ts", to: "src/b/1.ts", line: 3 },
        { from: "src/a/2.ts", to: "src/b/2.ts", line: 7 },
        { from: "src/a/1.ts", to: "external:express" },
      ]),
    );

    expect(
      graph.edges.map((edge) => [edge.from, edge.to, edge.isExternal, edge.evidence.length]),
    ).toEqual([
      ["a", "b", false, 2],
      ["a", "express", true, 1],
    ]);
    expect(moduleEdges(graph).map((edge) => edge.to)).toEqual(["b"]);
  });

  it("ignores edges inside a module and edges to or from files outside every module", () => {
    const graph = graphOf(
      spec,
      factsOf([
        { from: "src/a/1.ts", to: "src/a/2.ts" },
        { from: "scripts/x.ts", to: "src/a/1.ts" },
        { from: "src/a/1.ts", to: "scripts/x.ts" },
      ]),
    );

    expect(graph.edges).toEqual([]);
  });
});
