import type { ArchGraph, GraphEdge } from "@arch/graph";
import { plural } from "@/shared/lib/format.ts";
import type { PanelRow } from "@/shared/lib/panel-row.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";
import { type LayerGroup, layerGroups } from "./layer-groups.ts";
import { touches } from "./module-panel-rows.ts";

const violationsOfLayer = (graph: ArchGraph, group: LayerGroup) =>
  graph.violations.filter((violation) =>
    group.nodes.some((name) => touches(graph, name, violation)),
  );

const arrows = (edges: readonly GraphEdge[]): string =>
  edges.map((edge) => `${edge.from} ${glyphs.arrow} ${edge.to}`).join(", ");

const crossings = (
  graph: ArchGraph,
  group: LayerGroup,
  isOutgoing: boolean,
): { other: string; edges: GraphEdge[] }[] => {
  const mine = new Set(group.nodes);
  const layerOf = new Map(graph.nodes.map((node) => [node.name, node.layer]));
  const edges = graph.edges.filter((edge) =>
    isOutgoing
      ? mine.has(edge.from) && !mine.has(edge.to)
      : mine.has(edge.to) && !mine.has(edge.from),
  );
  return layerGroups(graph).flatMap((other) => {
    const found = edges.filter(
      (edge) => layerOf.get(isOutgoing ? edge.to : edge.from) === other.layer,
    );
    return found.length > 0 ? [{ other: other.layer, edges: found }] : [];
  });
};

const crossingRows = (graph: ArchGraph, group: LayerGroup, isOutgoing: boolean): PanelRow[] => {
  const found = crossings(graph, group, isOutgoing);
  return [
    ...(found.length > 0
      ? [
          {
            key: isOutgoing ? "out" : "in",
            text: isOutgoing ? "depends on" : "used by",
            color: theme.muted,
          },
        ]
      : []),
    ...found.map(({ other, edges }) => {
      const isBroken = edges.some((edge) => edge.status === "violation");
      return {
        key: `${isOutgoing ? "out" : "in"}-${other}`,
        text: `  ${isOutgoing ? glyphs.arrow : glyphs.back} ${other}  ${plural(edges.length, "edge")}  ${arrows(edges)}`,
        ...(isBroken ? { color: theme.error } : {}),
      };
    }),
  ];
};

export const layerPanelRows = (graph: ArchGraph, layer: string): PanelRow[] => {
  const group = layerGroups(graph).find((candidate) => candidate.layer === layer);
  if (!group) return [];
  const files = graph.nodes
    .filter((node) => group.nodes.includes(node.name))
    .reduce((sum, node) => sum + node.files, 0);
  const inside = graph.edges.filter(
    (edge) => group.nodes.includes(edge.from) && group.nodes.includes(edge.to),
  );
  const broken = violationsOfLayer(graph, group);
  return [
    {
      key: "title",
      text: `${layer} · ${plural(group.nodes.length, "module")} · ${plural(files, "file")}`,
      bold: true,
    },
    ...crossingRows(graph, group, true),
    ...crossingRows(graph, group, false),
    ...(inside.length > 0
      ? [
          { key: "within", text: "inside the layer", color: theme.muted },
          { key: "within-edges", text: `  ${arrows(inside)}` },
        ]
      : []),
    ...(broken.length > 0 ? [{ key: "violations", text: "violations", color: theme.muted }] : []),
    ...broken.map((violation) => ({
      key: `violation-${violation.id}`,
      text: `  ${glyphs.failed} ${violation.rule}: ${violation.message}`,
      color: theme.error,
    })),
  ];
};
