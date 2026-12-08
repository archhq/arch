import type { ArchGraph } from "../model/build-graph.ts";

export type Band = { layer: string; nodes: string[] };

export const rankLayers = (graph: ArchGraph): Band[] =>
  [...graph.layers]
    .reverse()
    .map((layer) => ({
      layer,
      nodes: graph.nodes.filter((node) => node.layer === layer).map((node) => node.name),
    }))
    .filter((band) => band.nodes.length > 0);
