import type { Spec, Violation } from "@arch/schema";
import { parseFlowStep } from "@arch/spec";
import { type ModuleGraph, moduleEdges } from "../graph/build-module-graph.ts";
import { ARROW } from "./evidence.ts";

export const FLOWS_RULE = "flows";
const LEADING_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*/;

export type StepEvidence = "runtime" | "edge" | "contract" | "missing";

const hasContractFor = (
  spec: Spec,
  provider: string,
  consumer: string,
  message: string,
): boolean => {
  const name = LEADING_NAME.exec(message)?.[0];
  return spec.modules[provider]!.provides.some((contract) => {
    const declared = spec.contracts[contract];
    const isNamed =
      name !== undefined && [...declared!.methods, ...declared!.events].includes(name);
    return isNamed && spec.modules[consumer]!.consumes.includes(contract);
  });
};

export const stepEvidence = (
  spec: Spec,
  linked: ReadonlySet<string>,
  step: string,
): StepEvidence => {
  const parts = parseFlowStep(step)!;
  const { from, to, message } = parts;
  if (!(from in spec.modules) || !(to in spec.modules)) return "runtime";
  if (linked.has(`${from}${ARROW}${to}`) || linked.has(`${to}${ARROW}${from}`)) return "edge";
  if (hasContractFor(spec, from, to, message) || hasContractFor(spec, to, from, message))
    return "contract";
  return "missing";
};

export const checkFlows = (spec: Spec, graph: ModuleGraph): Violation[] => {
  const linked = new Set(moduleEdges(graph).map((edge) => `${edge.from}${ARROW}${edge.to}`));
  return Object.entries(spec.flows).flatMap(([flow, steps]) =>
    steps.flatMap((step, index) =>
      stepEvidence(spec, linked, step) === "missing"
        ? [
            {
              id: `${FLOWS_RULE}:${flow}[${index}]`,
              rule: FLOWS_RULE,
              kind: "flows" as const,
              severity: "warning" as const,
              message: `step "${step}" of flow ${flow} has no edge in the code and no contract that names "${parseFlowStep(step)!.message}"`,
              why: "every step of a flow should be backed by a dependency in the code or a contract method or event",
              evidence: [{ kind: "spec" as const, path: `flows.${flow}[${index}]` }],
            },
          ]
        : [],
    ),
  );
};
