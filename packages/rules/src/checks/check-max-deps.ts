import type { MaxDepsClause, Spec, SpecRule, Violation } from "@arch/schema";
import { type ModuleGraph, moduleEdges } from "../graph/build-module-graph.ts";
import { evidenceOf } from "./evidence.ts";
import { membersOf } from "./members.ts";

export const checkMaxDeps = (
  spec: Spec,
  graph: ModuleGraph,
  rule: SpecRule,
  maxDeps: MaxDepsClause,
): Violation[] => {
  const scope =
    maxDeps.of === undefined
      ? new Set(Object.keys(spec.modules))
      : membersOf(spec, maxDeps.of).modules;
  const edges = moduleEdges(graph);
  return [...scope].sort().flatMap((module) => {
    const deps = edges.filter((edge) => edge.from === module);
    if (deps.length <= maxDeps.max) return [];
    const names = deps.map((edge) => edge.to).sort();
    return [
      {
        id: `${rule.id}:${module}`,
        rule: rule.id,
        kind: "maxDeps" as const,
        severity: "error" as const,
        message: `${module} depends on ${deps.length} modules (${names.join(", ")}), more than ${maxDeps.max}`,
        why: rule.why ?? `a module may depend on at most ${maxDeps.max} other modules`,
        evidence: deps.map((edge) => evidenceOf(edge)[0]!),
      },
    ];
  });
};
