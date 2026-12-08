import type { Evidence, FactEdge } from "@arch/schema";
import type { ModuleEdge } from "../graph/build-module-graph.ts";

export const ARROW = "→";

export const edgeEvidence = (edge: FactEdge): Evidence => ({
  kind: "edge",
  file: edge.from,
  line: edge.line,
  to: edge.to,
  text: edge.text,
});

export const evidenceOf = (edge: ModuleEdge): Evidence[] => edge.evidence.map(edgeEvidence);

export const targetLabel = (edge: ModuleEdge): string =>
  edge.isExternal ? `external:${edge.to}` : edge.to;
