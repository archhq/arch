import type { ArchGraph } from "@arch/graph";

export type LayerGroup = { layer: string; nodes: string[] };

export const layerGroups = (graph: ArchGraph): LayerGroup[] =>
  [...graph.layers]
    .reverse()
    .map((layer) => ({
      layer,
      nodes: graph.nodes.filter((node) => node.layer === layer).map((node) => node.name),
    }))
    .filter((group) => group.nodes.length > 0);

export const groupIndexOf = (groups: readonly LayerGroup[], name: string): number =>
  Math.max(
    0,
    groups.findIndex((group) => group.nodes.includes(name)),
  );
