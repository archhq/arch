import type { FactEdge, Facts, FileMapping } from "@arch/schema";

export const EXTERNAL_PREFIX = "external:";

export type ModuleEdge = {
  from: string;
  to: string;
  isExternal: boolean;
  evidence: FactEdge[];
};

export type ModuleGraph = { edges: ModuleEdge[] };

type Target = { to: string; isExternal: boolean };

const targetOf = (edge: FactEdge, mapping: FileMapping): Target | undefined => {
  if (edge.to.startsWith(EXTERNAL_PREFIX)) {
    return { to: edge.to.slice(EXTERNAL_PREFIX.length), isExternal: true };
  }
  const module = mapping.moduleOf[edge.to];
  return module === undefined ? undefined : { to: module, isExternal: false };
};

export const buildModuleGraph = (facts: Facts, mapping: FileMapping): ModuleGraph => {
  const edges = new Map<string, ModuleEdge>();
  for (const edge of facts.edges) {
    const from = mapping.moduleOf[edge.from];
    const target = targetOf(edge, mapping);
    if (from === undefined || target === undefined) continue;
    if (!target.isExternal && target.to === from) continue;
    const key = JSON.stringify([from, target.to, target.isExternal]);
    const existing = edges.get(key);
    if (existing) existing.evidence.push(edge);
    else edges.set(key, { from, ...target, evidence: [edge] });
  }
  return { edges: [...edges.values()] };
};

export const moduleEdges = (graph: ModuleGraph): ModuleEdge[] =>
  graph.edges.filter((edge) => !edge.isExternal);
