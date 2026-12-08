import type { SpecRule, Violation } from "@arch/schema";
import { type ModuleEdge, type ModuleGraph, moduleEdges } from "../graph/build-module-graph.ts";
import { shortestCycle, stronglyConnected } from "../graph/strongly-connected.ts";
import { ARROW, evidenceOf } from "./evidence.ts";

const NO_CYCLES_WHY = "modules in a cycle cannot be understood, tested or changed apart";

const adjacencyOf = (edges: readonly ModuleEdge[]): Map<string, string[]> => {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    adjacency.set(edge.from, [...(adjacency.get(edge.from) ?? []), edge.to]);
    if (!adjacency.has(edge.to)) adjacency.set(edge.to, []);
  }
  return adjacency;
};

export const checkNoCycles = (graph: ModuleGraph, rule: SpecRule): Violation[] => {
  const edges = moduleEdges(graph);
  const adjacency = adjacencyOf(edges);
  const edgeOf = new Map(edges.map((edge) => [`${edge.from}${ARROW}${edge.to}`, edge]));
  return stronglyConnected(adjacency)
    .filter((component) => component.length > 1)
    .map((component) => {
      const cycle = shortestCycle(adjacency, component);
      const hops = cycle.slice(1).map((to, index) => edgeOf.get(`${cycle[index]}${ARROW}${to}`)!);
      const others =
        component.length > cycle.length - 1 ? ` (the cycle joins ${component.join(", ")})` : "";
      return {
        id: `${rule.id}:${component.join("+")}`,
        rule: rule.id,
        kind: "noCycles",
        severity: "error",
        message: `cycle: ${cycle.join(` ${ARROW} `)}${others}`,
        why: rule.why ?? NO_CYCLES_WHY,
        evidence: hops.flatMap(evidenceOf),
      };
    });
};
