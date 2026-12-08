import type { Spec, Violation } from "@arch/schema";
import { type ModuleGraph, moduleEdges } from "../graph/build-module-graph.ts";
import { ARROW, evidenceOf } from "./evidence.ts";

export const LAYERS_RULE = "layers";
export const LAYERS_WHY =
  "dependencies point inward: a module may use modules of its own layer or of an inner one (layers.order lists the innermost first)";

export const checkLayers = (spec: Spec, graph: ModuleGraph): Violation[] => {
  const rank = new Map(spec.layers.order.map((layer, index) => [layer, index]));
  const layerOf = (module: string) => spec.modules[module]!.layer;
  return moduleEdges(graph)
    .filter((edge) => rank.get(layerOf(edge.to))! > rank.get(layerOf(edge.from))!)
    .map((edge) => ({
      id: `${LAYERS_RULE}:${edge.from}${ARROW}${edge.to}`,
      rule: LAYERS_RULE,
      kind: "layers",
      severity: "error",
      message: `${edge.from} (${layerOf(edge.from)}) depends on ${edge.to} (${layerOf(edge.to)}), an outer layer`,
      why: LAYERS_WHY,
      evidence: evidenceOf(edge),
    }));
};
