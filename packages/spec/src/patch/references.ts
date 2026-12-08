import { FLOW_STEP_PATTERN, type Spec, type SpecRule } from "@arch/schema";

const STEP_WITH_INDICES = new RegExp(FLOW_STEP_PATTERN.source, "ud");

const ruleNames = (rule: SpecRule): string[] => [
  ...(rule.forbid ? [rule.forbid.from, ...[rule.forbid.to].flat()] : []),
  ...(rule.maxDeps?.of === undefined ? [] : [rule.maxDeps.of]),
];

const stepParticipants = (step: string): string[] => {
  const match = STEP_WITH_INDICES.exec(step);
  return match ? [match[1]!, match[2]!] : [];
};

export const nameOwner = (spec: Spec, name: string): string | undefined => {
  if (Object.hasOwn(spec.modules, name)) return "module";
  if (Object.hasOwn(spec.infra, name)) return "infra node";
  if (spec.layers.order.includes(name)) return "layer";
  return undefined;
};

export const referencesTo = (spec: Spec, name: string): string[] => [
  ...Object.entries(spec.modules)
    .filter(([, module]) => module.deps.includes(name))
    .map(([other]) => `modules.${other}.deps`),
  ...Object.entries(spec.infra).flatMap(([infra, node]) => [
    ...(node.hosts.includes(name) ? [`infra.${infra}.hosts`] : []),
    ...(node.usedBy.includes(name) ? [`infra.${infra}.usedBy`] : []),
  ]),
  ...Object.entries(spec.flows).flatMap(([flow, steps]) =>
    steps.flatMap((step, index) =>
      stepParticipants(step).includes(name) ? [`flows.${flow}[${index}]`] : [],
    ),
  ),
  ...spec.rules.flatMap((rule, index) =>
    ruleNames(rule).includes(name) ? [`rules[${index}] (${rule.id})`] : [],
  ),
];

export const contractReferences = (spec: Spec, name: string): string[] =>
  Object.entries(spec.modules).flatMap(([module, shape]) => [
    ...(shape.provides.includes(name) ? [`modules.${module}.provides`] : []),
    ...(shape.consumes.includes(name) ? [`modules.${module}.consumes`] : []),
  ]);

const swap = (from: string, to: string) => (name: string) => (name === from ? to : name);

const renameInStep = (step: string, from: string, to: string): string => {
  const match = STEP_WITH_INDICES.exec(step);
  if (!match?.indices) return step;
  let result = step;
  for (const group of [2, 1]) {
    const [start, end] = match.indices[group]!;
    if (match[group] === from) result = `${result.slice(0, start)}${to}${result.slice(end)}`;
  }
  return result;
};

export const renameReferences = (spec: Spec, from: string, to: string): void => {
  const rename = swap(from, to);
  for (const module of Object.values(spec.modules)) module.deps = module.deps.map(rename);
  for (const node of Object.values(spec.infra)) {
    node.hosts = node.hosts.map(rename);
    node.usedBy = node.usedBy.map(rename);
  }
  for (const [flow, steps] of Object.entries(spec.flows)) {
    spec.flows[flow] = steps.map((step) => renameInStep(step, from, to));
  }
  for (const rule of spec.rules) {
    if (rule.forbid) {
      rule.forbid.from = rename(rule.forbid.from);
      const target = rule.forbid.to;
      rule.forbid.to = Array.isArray(target) ? target.map(rename) : rename(target);
    }
    if (rule.maxDeps?.of !== undefined) rule.maxDeps.of = rename(rule.maxDeps.of);
  }
};
