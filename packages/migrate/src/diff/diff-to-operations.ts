import type { Facts, Impact, MigrationOp, Patch, Spec } from "@arch/schema";
import { violationKey } from "@arch/rules";
import { mapFiles } from "@arch/spec";
import { patchOpIndex } from "./patch-op-index.ts";

export type DiffInput = {
  before: Spec;
  after: Spec;
  impact: Impact;
  /** The facts the impact was computed on; without them there is no code to rewire. */
  facts?: Facts;
  /** The patch the change came from, to link operations to its ops. */
  patch?: Patch;
};

const MODULE_KINDS = [
  "addModule",
  "removeModule",
  "moveModule",
  "renameModule",
  "setPath",
] as const;

const createModules = ({ after, impact, patch }: DiffInput): MigrationOp[] =>
  impact.modules.added.map((module) => ({
    kind: "createModule",
    patchOp: patchOpIndex(patch, ["addModule"], [module]),
    resolves: [],
    module,
    layer: after.modules[module]!.layer,
    path: after.modules[module]!.path,
  }));

const addContracts = ({ before, after, patch }: DiffInput): MigrationOp[] =>
  Object.keys(after.contracts)
    .filter((name) => !Object.hasOwn(before.contracts, name))
    .sort()
    .map((contract) => ({
      kind: "addContract",
      patchOp: patchOpIndex(patch, ["addContract"], [contract]),
      resolves: [],
      contract,
      owner: after.contracts[contract]!.owner ?? null,
    }));

const moveFiles = ({ impact, patch }: DiffInput): MigrationOp[] => {
  const groups = new Map<string, { from: string | null; to: string | null; files: string[] }>();
  for (const entry of impact.files) {
    if (entry.from === entry.to) continue;
    const key = `${entry.from ?? ""}\0${entry.to ?? ""}`;
    const group = groups.get(key) ?? { from: entry.from ?? null, to: entry.to ?? null, files: [] };
    group.files.push(entry.file);
    groups.set(key, group);
  }
  return [...groups.values()]
    .sort((a, b) => `${a.from}>${a.to}`.localeCompare(`${b.from}>${b.to}`))
    .map((group) => ({
      kind: "moveFiles",
      patchOp: patchOpIndex(patch, MODULE_KINDS, [group.to, group.from]),
      resolves: [],
      ...group,
    }));
};

/** Every new violation on the current code is work: the edges that break a rule in the new spec, grouped by the module they start in. */
const rewires = ({ after, impact, facts, patch }: DiffInput): MigrationOp[] => {
  if (!facts) return [];
  const moduleOf = mapFiles(after, Object.keys(facts.files)).moduleOf;
  const groups = new Map<
    string,
    { edges: Map<string, { from: string; line: number }>; keys: Set<string>; rules: Set<string> }
  >();
  for (const violation of impact.violations.added) {
    for (const evidence of violation.evidence) {
      if (evidence.kind !== "edge") continue;
      const module = moduleOf[evidence.file];
      if (!module) continue;
      const group = groups.get(module) ?? { edges: new Map(), keys: new Set(), rules: new Set() };
      group.edges.set(`${evidence.file}:${evidence.line}`, {
        from: evidence.file,
        line: evidence.line,
      });
      group.keys.add(violationKey(violation));
      group.rules.add(violation.rule);
      groups.set(module, group);
    }
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, group]) => ({
      kind: "rewire",
      patchOp: patchOpIndex(patch, ["setDeps", ...MODULE_KINDS], [module]),
      resolves: [...group.keys].sort(),
      module,
      edges: [...group.edges.values()].sort(
        (a, b) => a.from.localeCompare(b.from) || a.line - b.line,
      ),
      reason: `breaks ${[...group.rules].sort().join(", ")} in the new spec`,
    }));
};

const removeModules = ({ impact, patch }: DiffInput): MigrationOp[] =>
  impact.modules.removed.map((module) => ({
    kind: "removeModule",
    patchOp: patchOpIndex(patch, ["removeModule"], [module]),
    resolves: [],
    module,
  }));

/**
 * What the code has to do to match a changed spec, in the order that keeps each step possible:
 * new modules and contracts first, then files move, then edges are rewired, and removed modules go last.
 */
export const diffToOperations = (input: DiffInput): MigrationOp[] => [
  ...createModules(input),
  ...addContracts(input),
  ...moveFiles(input),
  ...rewires(input),
  ...removeModules(input),
];
