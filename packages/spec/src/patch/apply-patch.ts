import {
  type Cases,
  type Patch,
  type PatchOp,
  type Spec,
  type SpecContract,
  match,
} from "@arch/schema";
import { parseSpec } from "../check/parse-spec.ts";
import type { SpecIssue } from "../spec-result.ts";
import { contractReferences, nameOwner, referencesTo, renameReferences } from "./references.ts";

export type PatchResult =
  | { ok: true; spec: Spec; inverse: Patch }
  | { ok: false; issues: SpecIssue[] };

type Step = { issue: string } | { inverse: PatchOp[] };

const MAX_RATIONALE = 1000;
const fail = (issue: string): Step => ({ issue });
const done = (...inverse: PatchOp[]): Step => ({ inverse });

const known = (names: Iterable<string>): string => {
  const list = [...names];
  return list.length === 0 ? "none declared" : list.join(", ");
};

const missing = (kind: string, name: string, names: Iterable<string>): Step =>
  fail(`${kind} "${name}" does not exist (${kind}s: ${known(names)})`);

const taken = (spec: Spec, name: string): Step | undefined => {
  const owner = nameOwner(spec, name);
  return owner ? fail(`"${name}" is already the name of a ${owner}`) : undefined;
};

const blocked = (kind: string, name: string, references: string[]): Step | undefined =>
  references.length === 0
    ? undefined
    : fail(
        `${kind} "${name}" is still referenced by ${references.join(", ")}; change those first in the same patch`,
      );

const contractOp = (name: string, contract: SpecContract): PatchOp => ({
  op: "addContract",
  name,
  ...(contract.owner === undefined ? {} : { owner: contract.owner }),
  methods: contract.methods,
  events: contract.events,
  ...(contract.schema === undefined ? {} : { schema: contract.schema }),
});

const STEPS: Cases<"op", PatchOp, (spec: Spec) => Step> = {
  addModule:
    ({ op: _op, name, ...module }) =>
    (spec) => {
      const clash = taken(spec, name);
      if (clash) return clash;
      spec.modules[name] = module;
      return done({ op: "removeModule", name });
    },
  removeModule:
    ({ name }) =>
    (spec) => {
      const module = Object.hasOwn(spec.modules, name) ? spec.modules[name] : undefined;
      if (!module) return missing("module", name, Object.keys(spec.modules));
      const still = blocked("module", name, referencesTo(spec, name));
      if (still) return still;
      delete spec.modules[name];
      return done({ op: "addModule", name, ...module });
    },
  moveModule:
    ({ name, layer }) =>
    (spec) => {
      const module = Object.hasOwn(spec.modules, name) ? spec.modules[name] : undefined;
      if (!module) return missing("module", name, Object.keys(spec.modules));
      const before = module.layer;
      module.layer = layer;
      return done({ op: "moveModule", name, layer: before });
    },
  renameModule:
    ({ name, newName }) =>
    (spec) => {
      const module = Object.hasOwn(spec.modules, name) ? spec.modules[name] : undefined;
      if (!module) return missing("module", name, Object.keys(spec.modules));
      const clash = taken(spec, newName);
      if (clash) return clash;
      delete spec.modules[name];
      spec.modules[newName] = module;
      renameReferences(spec, name, newName);
      return done({ op: "renameModule", name: newName, newName: name });
    },
  setPath:
    ({ name, path }) =>
    (spec) => {
      const module = Object.hasOwn(spec.modules, name) ? spec.modules[name] : undefined;
      if (!module) return missing("module", name, Object.keys(spec.modules));
      const before = module.path;
      module.path = path;
      return done({ op: "setPath", name, path: before });
    },
  addContract:
    ({ op: _op, name, ...contract }) =>
    (spec) => {
      if (Object.hasOwn(spec.contracts, name)) return fail(`contract "${name}" already exists`);
      spec.contracts[name] = contract;
      return done({ op: "removeContract", name });
    },
  updateContract:
    ({ op: _op, name, ...fields }) =>
    (spec) => {
      const contract = Object.hasOwn(spec.contracts, name) ? spec.contracts[name] : undefined;
      if (!contract) return missing("contract", name, Object.keys(spec.contracts));
      const inverse: PatchOp & { op: "updateContract" } = { op: "updateContract", name };
      if (fields.owner !== undefined) {
        inverse.owner = contract.owner ?? null;
        if (fields.owner === null) delete contract.owner;
        else contract.owner = fields.owner;
      }
      if (fields.schema !== undefined) {
        inverse.schema = contract.schema ?? null;
        if (fields.schema === null) delete contract.schema;
        else contract.schema = fields.schema;
      }
      if (fields.methods !== undefined) {
        inverse.methods = contract.methods;
        contract.methods = fields.methods;
      }
      if (fields.events !== undefined) {
        inverse.events = contract.events;
        contract.events = fields.events;
      }
      return done(inverse);
    },
  removeContract:
    ({ name }) =>
    (spec) => {
      const contract = Object.hasOwn(spec.contracts, name) ? spec.contracts[name] : undefined;
      if (!contract) return missing("contract", name, Object.keys(spec.contracts));
      const still = blocked("contract", name, contractReferences(spec, name));
      if (still) return still;
      delete spec.contracts[name];
      return done(contractOp(name, contract));
    },
  setDeps:
    ({ op: _op, module: name, ...fields }) =>
    (spec) => {
      const module = Object.hasOwn(spec.modules, name) ? spec.modules[name] : undefined;
      if (!module) return missing("module", name, Object.keys(spec.modules));
      const inverse: PatchOp & { op: "setDeps" } = { op: "setDeps", module: name };
      for (const field of ["deps", "provides", "consumes"] as const) {
        const value = fields[field];
        if (value === undefined) continue;
        inverse[field] = module[field];
        module[field] = value;
      }
      return done(inverse);
    },
  addFlow:
    ({ name, steps }) =>
    (spec) => {
      if (Object.hasOwn(spec.flows, name)) return fail(`flow "${name}" already exists`);
      spec.flows[name] = steps;
      return done({ op: "removeFlow", name });
    },
  updateFlow:
    ({ name, steps }) =>
    (spec) => {
      const before = Object.hasOwn(spec.flows, name) ? spec.flows[name] : undefined;
      if (!before) return missing("flow", name, Object.keys(spec.flows));
      spec.flows[name] = steps;
      return done({ op: "updateFlow", name, steps: before });
    },
  removeFlow:
    ({ name }) =>
    (spec) => {
      const before = Object.hasOwn(spec.flows, name) ? spec.flows[name] : undefined;
      if (!before) return missing("flow", name, Object.keys(spec.flows));
      delete spec.flows[name];
      return done({ op: "addFlow", name, steps: before });
    },
  addRule:
    ({ rule, at }) =>
    (spec) => {
      if (spec.rules.some((other) => other.id === rule.id))
        return fail(`rule "${rule.id}" already exists`);
      spec.rules.splice(Math.min(at ?? spec.rules.length, spec.rules.length), 0, rule);
      return done({ op: "removeRule", id: rule.id });
    },
  removeRule:
    ({ id }) =>
    (spec) => {
      const index = spec.rules.findIndex((rule) => rule.id === id);
      if (index < 0)
        return missing(
          "rule",
          id,
          spec.rules.map((rule) => rule.id),
        );
      const [rule] = spec.rules.splice(index, 1);
      return done({ op: "addRule", rule: rule!, at: index });
    },
  setInfra:
    ({ op: _op, name, ...node }) =>
    (spec) => {
      const before = Object.hasOwn(spec.infra, name) ? spec.infra[name] : undefined;
      if (!before) {
        const clash = taken(spec, name);
        if (clash) return clash;
      }
      spec.infra[name] = node;
      return done(before ? { op: "setInfra", name, ...before } : { op: "removeInfra", name });
    },
  removeInfra:
    ({ name }) =>
    (spec) => {
      const before = Object.hasOwn(spec.infra, name) ? spec.infra[name] : undefined;
      if (!before) return missing("infra node", name, Object.keys(spec.infra));
      const still = blocked("infra node", name, referencesTo(spec, name));
      if (still) return still;
      delete spec.infra[name];
      return done({ op: "setInfra", name, ...before });
    },
};

const undoRationale = (rationale: string): string => `undo: ${rationale}`.slice(0, MAX_RATIONALE);

export const applyPatch = (spec: Spec, patch: Patch): PatchResult => {
  const draft = structuredClone(spec);
  const inverse: PatchOp[] = [];
  for (const [index, op] of patch.ops.entries()) {
    const step = match(op, "op", STEPS)(draft);
    if ("issue" in step)
      return { ok: false, issues: [{ path: `ops[${index}]`, message: step.issue }] };
    inverse.unshift(...step.inverse);
  }
  const checked = parseSpec(draft);
  if (!checked.ok) {
    return {
      ok: false,
      issues: checked.issues.map((issue) => ({
        path: issue.path,
        message: `after the patch: ${issue.message}`,
      })),
    };
  }
  return {
    ok: true,
    spec: checked.spec,
    inverse: { rationale: undoRationale(patch.rationale), ops: inverse },
  };
};
