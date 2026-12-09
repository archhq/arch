import { createEditHandlers } from "@arch/mcp";
import { type RulesResult, moduleEdges } from "@arch/rules";

const NO_PATCHES = "Patches are not used here. Read the violations without a patch.";

/** get_facts and check_rules over a fixed result, for agents that read the architecture but do not change the spec. */
export const createReadingHandlers = (result: RulesResult) => {
  const handlers = createEditHandlers({
    facts: () => ({
      edges: moduleEdges(result.graph).map((edge) => ({
        from: edge.from,
        to: edge.to,
        evidence: edge.evidence.map((fact) => ({
          file: fact.from,
          line: fact.line,
          text: fact.text,
        })),
      })),
      unmapped: result.files.unmapped,
    }),
    violations: () => result.violations,
    impact: () => ({ ok: false, issues: [NO_PATCHES] }),
    propose: () => ({ kind: "exhausted" }),
    ask: async () => undefined,
  });
  return { get_facts: handlers.get_facts, check_rules: handlers.check_rules };
};
