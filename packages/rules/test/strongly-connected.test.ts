import { describe, expect, it } from "vitest";
import { shortestCycle, stronglyConnected } from "../src/index.ts";

const graphOf = (edges: Record<string, string[]>) => new Map(Object.entries(edges));

describe("stronglyConnected", () => {
  it("finds every component, cycles and single nodes alike", () => {
    const graph = graphOf({ a: ["b"], b: ["c"], c: ["a", "d"], d: ["e"], e: ["d"], f: [] });

    expect(stronglyConnected(graph).sort()).toEqual([["a", "b", "c"], ["d", "e"], ["f"]]);
  });

  it("handles a node that only appears as a target", () => {
    expect(stronglyConnected(graphOf({ a: ["z"] }))).toEqual([["z"], ["a"]]);
  });
});

describe("shortestCycle", () => {
  it("walks the shortest way from the first member back to itself", () => {
    const graph = graphOf({ a: ["b", "c"], b: ["a"], c: ["d"], d: ["a"] });

    expect(shortestCycle(graph, ["a", "b", "c", "d"])).toEqual(["a", "b", "a"]);
    expect(shortestCycle(graph, ["d", "c", "a"])).toEqual(["a", "c", "d", "a"]);
  });

  it("steps over nodes outside the component and nodes it has seen", () => {
    const graph = graphOf({ a: ["x", "b", "c"], b: ["c"], c: ["a"] });

    expect(shortestCycle(graph, ["a", "b", "c"])).toEqual(["a", "c", "a"]);
  });
});
