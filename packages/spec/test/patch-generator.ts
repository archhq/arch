import { type Patch, type PatchOp, Spec, type SpecInput } from "@arch/schema";
import { applyPatch } from "../src/index.ts";

export type Random = {
  int(max: number): number;
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
};

export const seeded = (seed: number): Random => {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    int: (max) => Math.floor(next() * max),
    pick: (items) => items[Math.floor(next() * items.length)]!,
    chance: (p) => next() < p,
  };
};

const subset = <T>(random: Random, items: readonly T[], p = 0.4): T[] =>
  items.filter(() => random.chance(p));

export const randomSpec = (random: Random): Spec => {
  const layers = ["edge", "app", "core", "infra"].slice(0, 2 + random.int(3));
  const contracts = ["Store", "Clock", "Bus"].slice(0, random.int(4));
  const moduleNames = ["web", "api", "auth", "game", "db", "mail"].slice(0, 2 + random.int(5));
  const modules: SpecInput["modules"] = {};
  for (const [index, name] of moduleNames.entries()) {
    modules[name] = {
      layer: random.pick(layers),
      path: `src/${name}`,
      deps: subset(random, moduleNames.slice(0, index)),
      provides: subset(random, contracts, 0.3),
      consumes: subset(random, contracts, 0.3),
    };
  }
  const infra = random.chance(0.6)
    ? {
        queue: {
          kind: "redis",
          hosts: subset(random, moduleNames),
          usedBy: subset(random, moduleNames),
        },
      }
    : {};
  const participants = [...moduleNames, ...Object.keys(infra)];
  const flows: SpecInput["flows"] = {};
  for (const flow of ["login", "play"].slice(0, random.int(3))) {
    flows[flow] = Array.from(
      { length: 1 + random.int(3) },
      (_, index) => `${random.pick(participants)} → ${random.pick(participants)}: step ${index}`,
    );
  }
  const rules: SpecInput["rules"] = [
    { id: "no-cycles", noCycles: true, why: "cycles hide layering" },
    ...(random.chance(0.6)
      ? [
          {
            id: "pure",
            forbid: { from: random.pick(moduleNames), to: [random.pick(layers)] },
            why: "keep it pure",
          },
        ]
      : []),
    ...(random.chance(0.4)
      ? [{ id: "small", maxDeps: { max: 3, of: random.pick(moduleNames) } }]
      : []),
  ];
  return Spec.parse({
    name: "random",
    layers: { order: layers },
    contracts: Object.fromEntries(
      contracts.map((name) => [name, { methods: ["call"], events: [] }]),
    ),
    modules,
    flows,
    infra,
    rules,
  });
};

const freshName = (random: Random, spec: Spec, prefix: string): string =>
  `${prefix}${random.int(1000)}x${Object.keys(spec.modules).length}`;

const candidateOp = (random: Random, spec: Spec): PatchOp => {
  const modules = Object.keys(spec.modules);
  const layers = spec.layers.order;
  const contracts = Object.keys(spec.contracts);
  const module = random.pick(modules);
  const ops: (() => PatchOp)[] = [
    () => ({
      op: "addModule",
      name: freshName(random, spec, "m"),
      layer: random.pick(layers),
      path: `src/new${random.int(99)}`,
      deps: subset(random, modules),
      provides: subset(random, contracts),
      consumes: [],
    }),
    () => ({ op: "removeModule", name: module }),
    () => ({ op: "moveModule", name: module, layer: random.pick(layers) }),
    () => ({ op: "renameModule", name: module, newName: freshName(random, spec, "r") }),
    () => ({ op: "setPath", name: module, path: `lib/${module}${random.int(9)}` }),
    () => ({
      op: "addContract",
      name: `C${random.int(999)}`,
      owner: random.pick(layers),
      methods: ["run"],
      events: random.chance(0.5) ? ["done"] : [],
    }),
    () => ({
      op: "updateContract",
      name: random.pick(contracts.length ? contracts : ["Nope"]),
      ...(random.chance(0.5)
        ? { owner: random.chance(0.5) ? null : random.pick(layers) }
        : { methods: ["a", "b"] }),
      ...(random.chance(0.3) ? { schema: random.chance(0.5) ? null : { v: 1 } } : {}),
    }),
    () => ({ op: "removeContract", name: random.pick(contracts.length ? contracts : ["Nope"]) }),
    () => ({
      op: "setDeps",
      module,
      deps: subset(
        random,
        modules.filter((other) => other !== module),
      ),
      ...(random.chance(0.5) ? { consumes: subset(random, contracts) } : {}),
    }),
    () => ({
      op: "addFlow",
      name: `f${random.int(999)}`,
      steps: [`${random.pick(modules)} → ${random.pick(modules)}: go`],
    }),
    () => ({
      op: "updateFlow",
      name: random.pick(Object.keys(spec.flows).length ? Object.keys(spec.flows) : ["nope"]),
      steps: [`${module} -> ${random.pick(modules)}: again`],
    }),
    () => ({
      op: "removeFlow",
      name: random.pick(Object.keys(spec.flows).length ? Object.keys(spec.flows) : ["nope"]),
    }),
    () => ({
      op: "addRule",
      rule: {
        id: `r${random.int(999)}`,
        forbid: { from: module, to: random.pick(layers) },
        why: "random rule",
      },
      ...(random.chance(0.5) ? { at: 0 } : {}),
    }),
    () => ({ op: "removeRule", id: random.pick(spec.rules.map((rule) => rule.id).concat("nope")) }),
    () => ({
      op: "setInfra",
      name: random.chance(0.5) ? "queue" : `i${random.int(99)}`,
      kind: "db",
      hosts: subset(random, modules),
      usedBy: [],
    }),
    () => ({ op: "removeInfra", name: random.pick(Object.keys(spec.infra).concat("nope")) }),
  ];
  return random.pick(ops)();
};

/** Builds a patch of up to `size` ops, each valid on the spec the previous ones produced. */
export const randomPatch = (random: Random, spec: Spec, size: number): Patch | undefined => {
  const ops: PatchOp[] = [];
  let current = spec;
  for (let tries = 0; ops.length < size && tries < size * 20; tries++) {
    const op = candidateOp(random, current);
    const applied = applyPatch(current, { rationale: "step", ops: [op] });
    if (!applied.ok) continue;
    ops.push(op);
    current = applied.spec;
  }
  return ops.length === 0 ? undefined : { rationale: "random patch", ops };
};
