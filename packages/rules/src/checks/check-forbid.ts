import type { ForbidClause, Spec, SpecRule, Violation } from "@arch/schema";
import type { ModuleEdge, ModuleGraph } from "../graph/build-module-graph.ts";
import { ARROW, evidenceOf, targetLabel } from "./evidence.ts";
import { type Members, membersOf, unionMembers } from "./members.ts";

const targetsOf = (forbid: ForbidClause): string[] =>
  Array.isArray(forbid.to) ? forbid.to : [forbid.to];

const isForbidden = (edge: ModuleEdge, from: Members, to: Members): boolean =>
  from.modules.has(edge.from) &&
  (edge.isExternal ? to.externals.has(edge.to) : to.modules.has(edge.to));

export const checkForbid = (
  spec: Spec,
  graph: ModuleGraph,
  rule: SpecRule,
  forbid: ForbidClause,
): Violation[] => {
  const from = membersOf(spec, forbid.from);
  const to = unionMembers(targetsOf(forbid).map((name) => membersOf(spec, name)));
  const why = rule.why ?? `${forbid.from} must not depend on ${targetsOf(forbid).join(", ")}`;
  return graph.edges
    .filter((edge) => isForbidden(edge, from, to))
    .map((edge) => ({
      id: `${rule.id}:${edge.from}${ARROW}${targetLabel(edge)}`,
      rule: rule.id,
      kind: "forbid",
      severity: "error",
      message: `${edge.from} depends on ${targetLabel(edge)}, which ${rule.id} forbids`,
      why,
      evidence: evidenceOf(edge),
    }));
};
