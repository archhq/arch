import type { ArchGraph, GraphNode } from "./build-graph.ts";

export type Focus = { layer: string } | { module: string };

const MAX_LINE = 38;
const ELLIPSIS = "…";

const fit = (text: string): string =>
  text.length <= MAX_LINE ? text : `${text.slice(0, MAX_LINE - 1)}${ELLIPSIS}`;

const detailOf = (graph: ArchGraph, node: GraphNode): string[] => {
  const uses = graph.edges.filter((edge) => edge.from === node.name).length;
  const usedBy = graph.edges.filter((edge) => edge.to === node.name).length;
  const broken = new Set(
    graph.edges
      .filter((edge) => edge.from === node.name || edge.to === node.name)
      .flatMap((edge) => edge.violations.map((id) => id.split(":")[0]!)),
  );
  return [
    fit(node.path),
    `${node.files} ${node.files === 1 ? "file" : "files"} · uses ${uses} · used by ${usedBy}`,
    ...(node.provides.length > 0 ? [fit(`provides ${node.provides.join(", ")}`)] : []),
    ...(node.consumes.length > 0 ? [fit(`consumes ${node.consumes.join(", ")}`)] : []),
    ...(broken.size > 0 ? [fit(`✗ ${[...broken].join(", ")}`)] : []),
  ];
};

const focusNames = (graph: ArchGraph, focus: Focus): string[] =>
  "module" in focus
    ? [focus.module]
    : graph.nodes.filter((node) => node.layer === focus.layer).map((node) => node.name);

/** The graph around a layer or a module: the focused modules in detail, and the modules they touch as context. */
export const focusGraph = (graph: ArchGraph, focus: Focus): ArchGraph => {
  const focused = new Set(focusNames(graph, focus));
  const edges = graph.edges.filter((edge) => focused.has(edge.from) || focused.has(edge.to));
  const visible = new Set([...focused, ...edges.flatMap((edge) => [edge.from, edge.to])]);
  return {
    ...graph,
    nodes: graph.nodes
      .filter((node) => visible.has(node.name))
      .map((node) =>
        focused.has(node.name)
          ? { ...node, detail: detailOf(graph, node) }
          : { ...node, isContext: true },
      ),
    edges,
  };
};
