import { buildGraph, diffViews } from "@arch/graph";
import { checkRules } from "@arch/rules";
import type { Spec } from "@arch/schema";
import { specGraph } from "@/app/runners/view/load-diff.ts";
import type { EditState } from "./edit-ports.ts";

/**
 * The architecture before and after. Before is what the code does today, violations included. After is the spec
 * as proposed, with the code edges it will still have: the ones that break a rule are what the plan removes, so
 * they are left out, which is what makes a change that only touches code visible.
 */
export const proposalViews = (state: EditState, after: Spec) => {
  if (!state.facts || !state.result) return diffViews(specGraph(state.spec), specGraph(after));
  const result = checkRules({ spec: after, facts: state.facts, unmapped: state.unmapped });
  const planned = buildGraph({ spec: after, result });
  const fixed = {
    ...planned,
    edges: planned.edges.filter(
      (edge) => !(edge.violations.length > 0 && !edge.declared && edge.contracts.length === 0),
    ),
  };
  return diffViews(buildGraph({ spec: state.spec, result: state.result }), fixed);
};
