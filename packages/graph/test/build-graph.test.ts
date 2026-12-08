import { describe, expect, it } from "vitest";
import {
  edge,
  factsOf,
  graphOf,
  pokerEdges,
  pokerSpec,
  specOf,
  violationEdge,
} from "./fixtures.ts";

const statuses = (graph: ReturnType<typeof graphOf>) =>
  Object.fromEntries(graph.edges.map((item) => [`${item.from}→${item.to}`, item.status]));

describe("buildGraph", () => {
  it("draws declared and contract edges from the spec alone", () => {
    const graph = graphOf(pokerSpec);

    expect(graph.hasFacts).toBe(false);
    expect(statuses(graph)).toEqual({
      "lobby→poker": "contract",
      "lobby→storage": "contract",
      "session→poker": "contract",
      "session→ws": "contract",
    });
    expect(graph.nodes.map((node) => [node.name, node.layer, node.files])).toContainEqual([
      "poker",
      "domain",
      0,
    ]);
  });

  it("marks edges as violation, undeclared, unbacked, contract or ok from facts", () => {
    const spec = specOf({
      layers: { order: ["core", "app"] },
      modules: {
        a: { layer: "app", path: "src/a", deps: ["c"] },
        b: { layer: "app", path: "src/b", deps: ["c"] },
        c: { layer: "core", path: "src/c" },
        d: { layer: "core", path: "src/d" },
      },
      rules: [{ id: "no-d", forbid: { from: "c", to: "d" } }],
    });
    const files = ["src/a/x.ts", "src/b/x.ts", "src/c/x.ts", "src/d/x.ts"];
    const graph = graphOf(
      spec,
      factsOf(
        [
          edge("src/a/x.ts", "src/c/x.ts"),
          edge("src/a/x.ts", "src/b/x.ts"),
          edge("src/c/x.ts", "src/d/x.ts"),
          edge("src/c/x.ts", "src/d/x.ts", 2),
        ],
        files,
      ),
    );

    expect(statuses(graph)).toEqual({
      "a→b": "undeclared",
      "a→c": "ok",
      "b→c": "unbacked",
      "c→d": "violation",
    });
    const forbidden = graph.edges.find((item) => item.from === "c")!;
    expect(forbidden.violations).toEqual(["no-d:c→d"]);
    expect(forbidden.evidence.map((item) => item.line)).toEqual([1, 2]);
    expect(graph.nodes.find((node) => node.name === "a")?.files).toBe(1);
  });

  it("attaches each violation once to the module pair its evidence names", () => {
    const graph = graphOf(pokerSpec, factsOf([...pokerEdges, violationEdge]));
    const leak = graph.edges.find((item) => item.from === "poker" && item.to === "storage")!;

    expect(leak.status).toBe("violation");
    expect(leak.violations).toEqual([
      "domain-pure:poker→storage",
      "layers:poker→storage",
      "via-contracts:poker→storage",
    ]);
    expect(graph.violations.length).toBeGreaterThan(3);
  });
});
