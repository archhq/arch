import {
  type RulesResult,
  type StepEvidence,
  linkedModules,
  moduleEdges,
  stepEvidence,
} from "@arch/rules";
import type { FactEdge, FileMapping, Spec, Violation } from "@arch/schema";
import { parseFlowStep } from "@arch/spec";

export type EdgeStatus = "violation" | "undeclared" | "unbacked" | "contract" | "ok";

export type GraphNode = {
  name: string;
  layer: string;
  path: string;
  files: number;
  deps: string[];
  provides: string[];
  consumes: string[];
  detail?: string[];
  isContext?: boolean;
};

export type GraphEdge = {
  from: string;
  to: string;
  declared: boolean;
  contracts: string[];
  evidence: FactEdge[];
  violations: string[];
  status: EdgeStatus;
};

export type FlowStep = {
  index: number;
  text: string;
  from: string;
  to: string;
  message: string;
  evidence: StepEvidence;
};

export type ArchGraph = {
  name: string;
  layers: string[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  flows: Record<string, string[]>;
  flowSteps: Record<string, FlowStep[]>;
  violations: Violation[];
  hasFacts: boolean;
};

export type GraphInput = { spec: Spec; result?: RulesResult };

type DraftEdge = Omit<GraphEdge, "status">;

const pairKey = (from: string, to: string): string => JSON.stringify([from, to]);

const providersOf = (spec: Spec, contract: string): string[] =>
  Object.entries(spec.modules)
    .filter(([, module]) => module.provides.includes(contract))
    .map(([name]) => name);

const violationPairs = (violation: Violation, files: FileMapping): [string, string][] =>
  violation.evidence.flatMap((evidence) => {
    if (evidence.kind !== "edge") return [];
    const from = files.moduleOf[evidence.file];
    const to = files.moduleOf[evidence.to];
    return from !== undefined && to !== undefined && from !== to ? [[from, to]] : [];
  });

const statusOf = (edge: DraftEdge, hasFacts: boolean): EdgeStatus => {
  if (edge.violations.length > 0) return "violation";
  if (!edge.declared && edge.contracts.length === 0) return "undeclared";
  if (hasFacts && edge.evidence.length === 0) return "unbacked";
  return edge.contracts.length > 0 ? "contract" : "ok";
};

const fileCounts = (result: RulesResult | undefined): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const module of Object.values(result?.files.moduleOf ?? {})) {
    counts.set(module, (counts.get(module) ?? 0) + 1);
  }
  return counts;
};

const flowSteps = (spec: Spec, result: RulesResult | undefined): Record<string, FlowStep[]> => {
  const linked = result ? linkedModules(result.graph) : new Set<string>();
  return Object.fromEntries(
    Object.entries(spec.flows).map(([name, steps]) => [
      name,
      steps.map((text, index) => ({
        index,
        text,
        ...parseFlowStep(text)!,
        evidence: stepEvidence(spec, linked, text),
      })),
    ]),
  );
};

const compareEdges = (left: DraftEdge, right: DraftEdge): number =>
  left.from.localeCompare(right.from) || left.to.localeCompare(right.to);

export const buildGraph = ({ spec, result }: GraphInput): ArchGraph => {
  const drafts = new Map<string, DraftEdge>();
  const draft = (from: string, to: string): DraftEdge => {
    const key = pairKey(from, to);
    const existing = drafts.get(key);
    if (existing) return existing;
    const created = { from, to, declared: false, contracts: [], evidence: [], violations: [] };
    drafts.set(key, created);
    return created;
  };
  for (const [name, module] of Object.entries(spec.modules)) {
    for (const dep of module.deps.filter((dep) => dep !== name)) draft(name, dep).declared = true;
    for (const contract of module.consumes) {
      for (const provider of providersOf(spec, contract).filter((other) => other !== name)) {
        draft(name, provider).contracts.push(contract);
      }
    }
  }
  for (const edge of result ? moduleEdges(result.graph) : []) {
    draft(edge.from, edge.to).evidence.push(...edge.evidence);
  }
  for (const violation of result?.violations ?? []) {
    for (const [from, to] of violationPairs(violation, result!.files)) {
      const edge = draft(from, to);
      if (!edge.violations.includes(violation.id)) edge.violations.push(violation.id);
    }
  }
  const hasFacts = result !== undefined;
  const counts = fileCounts(result);
  return {
    name: spec.name,
    layers: spec.layers.order,
    nodes: Object.entries(spec.modules).map(([name, module]) => ({
      name,
      layer: module.layer,
      path: module.path,
      files: counts.get(name) ?? 0,
      deps: module.deps,
      provides: module.provides,
      consumes: module.consumes,
    })),
    edges: [...drafts.values()]
      .sort(compareEdges)
      .map((edge) => ({ ...edge, status: statusOf(edge, hasFacts) })),
    flows: spec.flows,
    flowSteps: flowSteps(spec, result),
    violations: result?.violations ?? [],
    hasFacts,
  };
};
