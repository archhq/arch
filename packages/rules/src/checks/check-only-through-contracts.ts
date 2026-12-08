import type { Spec, SpecRule, Violation } from "@arch/schema";
import { type ModuleEdge, type ModuleGraph, moduleEdges } from "../graph/build-module-graph.ts";
import { ARROW, evidenceOf } from "./evidence.ts";

const THROUGH_CONTRACTS_WHY =
  "a module may use another only through a contract it consumes and the other provides, or a dependency declared in deps";

const isDeclared = (spec: Spec, edge: ModuleEdge): boolean => {
  const from = spec.modules[edge.from]!;
  const to = spec.modules[edge.to]!;
  return (
    from.deps.includes(edge.to) || from.consumes.some((contract) => to.provides.includes(contract))
  );
};

export const checkOnlyThroughContracts = (
  spec: Spec,
  graph: ModuleGraph,
  rule: SpecRule,
): Violation[] =>
  moduleEdges(graph)
    .filter((edge) => !isDeclared(spec, edge))
    .map((edge) => ({
      id: `${rule.id}:${edge.from}${ARROW}${edge.to}`,
      rule: rule.id,
      kind: "onlyThroughContracts",
      severity: "error",
      message: `${edge.from} uses ${edge.to} without a contract between them or a declared dependency`,
      why: rule.why ?? THROUGH_CONTRACTS_WHY,
      evidence: evidenceOf(edge),
    }));
