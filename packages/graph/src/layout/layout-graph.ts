import type { ArchGraph, GraphEdge, GraphNode } from "../model/build-graph.ts";
import { orderInLayer } from "./order-in-layer.ts";
import { type BoxStyle, type Cell, type LineStyle, paintGrid } from "./paint-grid.ts";
import { type Box, type Label, placeBoxes } from "./place-boxes.ts";
import { rankLayers } from "./rank-layers.ts";
import { type Route, routeEdges } from "./route-edges.ts";

export type LaidRoute = Route & { edge: GraphEdge };
export type GraphLayout = {
  width: number;
  height: number;
  boxes: Box[];
  labels: Label[];
  routes: LaidRoute[];
};

export type PaintStyles = {
  line?: (edge: GraphEdge) => LineStyle;
  box?: (node: GraphNode) => BoxStyle;
};

const MIN_CHANNEL = 6;
const MAX_CHANNEL = 10;

const channelHeights = (bandOf: Map<string, number>, bands: number, edges: readonly GraphEdge[]) =>
  Array.from({ length: Math.max(0, bands - 1) }, (_, gap) => {
    const through = edges.filter((edge) => {
      const [a, b] = [bandOf.get(edge.from)!, bandOf.get(edge.to)!];
      return Math.min(a, b) <= gap && Math.max(a, b) >= gap;
    }).length;
    return Math.min(MAX_CHANNEL, Math.max(MIN_CHANNEL, 2 + Math.ceil(through / 2)));
  });

export const layoutGraph = (graph: ArchGraph): GraphLayout => {
  const bands = rankLayers(graph);
  const ordered = orderInLayer(
    bands.map((band) => band.nodes),
    graph.edges,
  );
  const bandOf = new Map(
    ordered.flatMap((nodes, band) => nodes.map((name) => [name, band] as const)),
  );
  const placement = placeBoxes(
    bands.map((band, index) => ({ layer: band.layer, nodes: ordered[index]! })),
    channelHeights(bandOf, bands.length, graph.edges),
    new Map(
      graph.nodes.flatMap((node) => (node.detail ? [[node.name, node.detail] as const] : [])),
    ),
  );
  const routes = routeEdges(
    { ...placement, rules: placement.labels.map((label) => label.y) },
    graph.edges,
  );
  const edgeOf = new Map(graph.edges.map((edge) => [`${edge.from}→${edge.to}`, edge]));
  return {
    width: placement.width,
    height: placement.height,
    boxes: placement.boxes,
    labels: placement.labels,
    routes: routes.map((route) => ({ ...route, edge: edgeOf.get(`${route.from}→${route.to}`)! })),
  };
};

export const paintLayout = (
  layout: GraphLayout,
  graph: ArchGraph,
  styles: PaintStyles = {},
): Cell[][] => {
  const nodes = new Map(graph.nodes.map((node) => [node.name, node]));
  return paintGrid({
    ...layout,
    routes: layout.routes.map((route) => ({
      ...route,
      style: styles.line?.(route.edge) ?? route.edge.status,
    })),
    ...(styles.box ? { boxStyle: (box: Box) => styles.box!(nodes.get(box.name)!) } : {}),
  });
};
