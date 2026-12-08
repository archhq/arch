import type { ArchGraph, GraphLayout } from "@arch/graph";

export const defaultSelection = (graph: ArchGraph, layout: GraphLayout): string => {
  const broken = graph.edges.find((edge) => edge.status === "violation");
  return broken?.from ?? layout.boxes[0]?.name ?? "";
};
