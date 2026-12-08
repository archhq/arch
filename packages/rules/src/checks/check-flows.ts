import type { Spec, Violation } from "@arch/schema";
import { parseFlowStep } from "@arch/spec";
import { type ModuleGraph, moduleEdges } from "../graph/build-module-graph.ts";
import { ARROW } from "./evidence.ts";

export const FLOWS_RULE = "flows";
const LEADING_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*/;

export type StepEvidenceKind = "runtime" | "edge" | "contract" | "event" | "missing";
export type StepEvidence = { kind: StepEvidenceKind; contract?: string };

type ContractMatch = { contract: string; isEvent: boolean };

const contractFor = (
  spec: Spec,
  provider: string,
  consumer: string,
  message: string,
): ContractMatch | undefined => {
  const name = LEADING_NAME.exec(message)?.[0];
  if (name === undefined) return undefined;
  for (const contract of spec.modules[provider]!.provides) {
    const declared = spec.contracts[contract]!;
    if (!spec.modules[consumer]!.consumes.includes(contract)) continue;
    if (declared.methods.includes(name)) return { contract, isEvent: false };
    if (declared.events.includes(name)) return { contract, isEvent: true };
  }
  return undefined;
};

export const stepEvidence = (
  spec: Spec,
  linked: ReadonlySet<string>,
  step: string,
): StepEvidence => {
  const { from, to, message } = parseFlowStep(step)!;
  if (!(from in spec.modules) || !(to in spec.modules)) return { kind: "runtime" };
  const match = contractFor(spec, from, to, message) ?? contractFor(spec, to, from, message);
  const contract = match ? { contract: match.contract } : {};
  if (linked.has(`${from}${ARROW}${to}`) || linked.has(`${to}${ARROW}${from}`)) {
    return { kind: "edge", ...contract };
  }
  if (!match) return { kind: "missing" };
  return { kind: match.isEvent ? "event" : "contract", ...contract };
};

export const linkedModules = (graph: ModuleGraph): Set<string> =>
  new Set(moduleEdges(graph).map((edge) => `${edge.from}${ARROW}${edge.to}`));

export const checkFlows = (spec: Spec, graph: ModuleGraph): Violation[] => {
  const linked = linkedModules(graph);
  return Object.entries(spec.flows).flatMap(([flow, steps]) =>
    steps.flatMap((step, index) =>
      stepEvidence(spec, linked, step).kind === "missing"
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
