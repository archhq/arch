import type { Spec, SpecRule } from "@arch/schema";
import { parseFlowStep } from "../flows/parse-flow-step.ts";
import type { SpecIssue } from "../spec-result.ts";

type NamedEntry = { name: string; kind: string; path: string };

const describeKnown = (known: Iterable<string>): string => {
  const names = [...known];
  return names.length === 0 ? "none declared" : `declared: ${names.join(", ")}`;
};

const unknownName = (kind: string, name: string, known: Iterable<string>): string =>
  `unknown ${kind} "${name}" (${describeKnown(known)})`;

const checkNames = (
  names: readonly string[],
  known: ReadonlySet<string>,
  kind: string,
  basePath: string,
): SpecIssue[] =>
  names.flatMap((name, index) =>
    known.has(name)
      ? []
      : [{ path: `${basePath}[${index}]`, message: unknownName(kind, name, known) }],
  );

const checkModules = (spec: Spec, layers: Set<string>, contracts: Set<string>): SpecIssue[] => {
  const modules = new Set(Object.keys(spec.modules));
  return Object.entries(spec.modules).flatMap(([name, module]) => {
    const base = `modules.${name}`;
    const layerIssues = layers.has(module.layer)
      ? []
      : [{ path: `${base}.layer`, message: unknownName("layer", module.layer, layers) }];
    const selfIssues = module.deps.flatMap((dependency, index) =>
      dependency === name
        ? [{ path: `${base}.deps[${index}]`, message: "a module cannot depend on itself" }]
        : [],
    );
    return [
      ...layerIssues,
      ...checkNames(module.deps, modules, "module", `${base}.deps`),
      ...selfIssues,
      ...checkNames(module.provides, contracts, "contract", `${base}.provides`),
      ...checkNames(module.consumes, contracts, "contract", `${base}.consumes`),
    ];
  });
};

const checkContractOwners = (spec: Spec, layers: Set<string>): SpecIssue[] =>
  Object.entries(spec.contracts).flatMap(([name, contract]) =>
    contract.owner === undefined || layers.has(contract.owner)
      ? []
      : [
          {
            path: `contracts.${name}.owner`,
            message: unknownName("layer", contract.owner, layers),
          },
        ],
  );

const checkInfra = (spec: Spec): SpecIssue[] => {
  const modules = new Set(Object.keys(spec.modules));
  return Object.entries(spec.infra).flatMap(([name, node]) => [
    ...checkNames(node.hosts, modules, "module", `infra.${name}.hosts`),
    ...checkNames(node.usedBy, modules, "module", `infra.${name}.usedBy`),
  ]);
};

const checkFlows = (spec: Spec): SpecIssue[] => {
  const participants = new Set([...Object.keys(spec.modules), ...Object.keys(spec.infra)]);
  return Object.entries(spec.flows).flatMap(([name, steps]) =>
    steps.flatMap((step, index) => {
      const parts = parseFlowStep(step);
      if (!parts) return [];
      return [parts.from, parts.to]
        .filter((participant) => !participants.has(participant))
        .map((participant) => ({
          path: `flows.${name}[${index}]`,
          message: unknownName("module or infra node", participant, participants),
        }));
    }),
  );
};

const ruleReferences = (rule: SpecRule, index: number): { name: string; path: string }[] => {
  const base = `rules[${index}]`;
  const forbid = rule.forbid;
  const targets = forbid ? (Array.isArray(forbid.to) ? forbid.to : [forbid.to]) : [];
  const targetPaths = targets.map((name, position) => ({
    name,
    path: Array.isArray(forbid?.to) ? `${base}.forbid.to[${position}]` : `${base}.forbid.to`,
  }));
  return [
    ...(forbid ? [{ name: forbid.from, path: `${base}.forbid.from` }] : []),
    ...targetPaths,
    ...(rule.maxDeps?.of ? [{ name: rule.maxDeps.of, path: `${base}.maxDeps.of` }] : []),
  ];
};

const checkRules = (spec: Spec, layers: Set<string>): SpecIssue[] => {
  const targets = new Set([...Object.keys(spec.modules), ...layers, ...Object.keys(spec.infra)]);
  return spec.rules
    .flatMap((rule, index) => ruleReferences(rule, index))
    .filter((reference) => !targets.has(reference.name))
    .map((reference) => ({
      path: reference.path,
      message: unknownName("module, layer or infra node", reference.name, targets),
    }));
};

const checkNamespaces = (spec: Spec): SpecIssue[] => {
  const entries: NamedEntry[] = [
    ...Object.keys(spec.modules).map((name) => ({
      name,
      kind: "module",
      path: `modules.${name}`,
    })),
    ...Object.keys(spec.infra).map((name) => ({
      name,
      kind: "infra node",
      path: `infra.${name}`,
    })),
    ...spec.layers.order.map((name, index) => ({
      name,
      kind: "layer",
      path: `layers.order[${index}]`,
    })),
  ];
  const firstKind = new Map<string, string>();
  return entries.flatMap((entry) => {
    const existing = firstKind.get(entry.name);
    if (existing === undefined) {
      firstKind.set(entry.name, entry.kind);
      return [];
    }
    return [
      {
        path: entry.path,
        message: `"${entry.name}" is already a ${existing}; rules and flows could not tell them apart, rename one`,
      },
    ];
  });
};

export const checkSpecReferences = (spec: Spec): SpecIssue[] => {
  const layers = new Set(spec.layers.order);
  const contracts = new Set(Object.keys(spec.contracts));
  return [
    ...checkNamespaces(spec),
    ...checkModules(spec, layers, contracts),
    ...checkContractOwners(spec, layers),
    ...checkInfra(spec),
    ...checkFlows(spec),
    ...checkRules(spec, layers),
  ];
};
