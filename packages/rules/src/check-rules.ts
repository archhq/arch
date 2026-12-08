import type {
  ArchConfig,
  Facts,
  FileMapping,
  MappingReport,
  Spec,
  SpecRule,
  Violation,
} from "@arch/schema";
import { mapFiles, mappingReport } from "@arch/spec";
import { type ModuleGraph, buildModuleGraph } from "./graph/build-module-graph.ts";
import { checkContracts } from "./checks/check-contracts.ts";
import { checkFlows } from "./checks/check-flows.ts";
import { checkForbid } from "./checks/check-forbid.ts";
import { checkLayers } from "./checks/check-layers.ts";
import { checkMapping } from "./checks/check-mapping.ts";
import { checkMaxDeps } from "./checks/check-max-deps.ts";
import { checkNoCycles } from "./checks/check-no-cycles.ts";
import { checkOnlyThroughContracts } from "./checks/check-only-through-contracts.ts";

export type RulesInput = { spec: Spec; facts: Facts; unmapped: ArchConfig["unmapped"] };

export type RulesResult = {
  violations: Violation[];
  mapping: MappingReport;
  files: FileMapping;
  graph: ModuleGraph;
};

const SEVERITY_ORDER = { error: 0, warning: 1 } as const;

const checkRule = (spec: Spec, graph: ModuleGraph, rule: SpecRule): Violation[] => {
  if (rule.forbid) return checkForbid(spec, graph, rule, rule.forbid);
  if (rule.maxDeps) return checkMaxDeps(spec, graph, rule, rule.maxDeps);
  if (rule.onlyThroughContracts) return checkOnlyThroughContracts(spec, graph, rule);
  return checkNoCycles(graph, rule);
};

export const compareViolations = (left: Violation, right: Violation): number =>
  SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity] ||
  left.rule.localeCompare(right.rule) ||
  left.id.localeCompare(right.id);

export const checkRules = ({ spec, facts, unmapped }: RulesInput): RulesResult => {
  const files = mapFiles(spec, Object.keys(facts.files));
  const mapping = mappingReport(files, unmapped);
  const graph = buildModuleGraph(facts, files);
  const violations = [
    ...checkMapping(mapping),
    ...checkLayers(spec, graph),
    ...spec.rules.flatMap((rule) => checkRule(spec, graph, rule)),
    ...checkContracts(spec),
    ...checkFlows(spec, graph),
  ];
  return { violations: violations.sort(compareViolations), mapping, files, graph };
};
