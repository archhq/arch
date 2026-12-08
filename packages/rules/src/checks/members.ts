import type { Spec } from "@arch/schema";

export type Members = { modules: ReadonlySet<string>; externals: ReadonlySet<string> };

export const membersOf = (spec: Spec, name: string): Members => {
  if (name in spec.modules) return { modules: new Set([name]), externals: new Set() };
  const infra = spec.infra[name];
  if (infra) return { modules: new Set(infra.hosts), externals: new Set([name]) };
  const inLayer = Object.entries(spec.modules)
    .filter(([, module]) => module.layer === name)
    .map(([moduleName]) => moduleName);
  return { modules: new Set(inLayer), externals: new Set() };
};

export const unionMembers = (all: readonly Members[]): Members => ({
  modules: new Set(all.flatMap((members) => [...members.modules])),
  externals: new Set(all.flatMap((members) => [...members.externals])),
});
