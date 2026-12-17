import type { ArchGraph, GraphEdge, GraphNode } from "../model/build-graph.ts";
import type { PaintStyles } from "../layout/layout-graph.ts";
import type { DiffMark } from "../layout/paint-grid.ts";

export type NodeField = "path" | "deps" | "provides" | "consumes";
export type NodeChange = { name: string; fields: NodeField[] };
export type NodeMove = { name: string; from: string; to: string };
export type EdgeRef = { from: string; to: string };

export type GraphDiff = {
  nodes: { added: string[]; removed: string[]; moved: NodeMove[]; changed: NodeChange[] };
  edges: { added: EdgeRef[]; removed: EdgeRef[]; changed: EdgeRef[] };
  flows: { added: string[]; removed: string[]; changed: string[] };
  isEmpty: boolean;
};

const NODE_FIELDS: readonly NodeField[] = ["path", "deps", "provides", "consumes"];

const edgeKey = (edge: EdgeRef): string => `${edge.from}→${edge.to}`;

/** The edges a change is read from: what the spec declares, and what breaks a rule, since a fix removes those. */
const specEdges = (graph: ArchGraph): Map<string, GraphEdge> =>
  new Map(
    graph.edges
      .filter((edge) => edge.declared || edge.contracts.length > 0 || edge.violations.length > 0)
      .map((edge) => [edgeKey(edge), edge]),
  );

const same = (left: unknown, right: unknown): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

const changedFields = (before: GraphNode, after: GraphNode): NodeField[] =>
  NODE_FIELDS.filter((field) => !same(before[field], after[field]));

const keyDiff = <T>(before: Map<string, T>, after: Map<string, T>) => ({
  added: [...after.keys()].filter((key) => !before.has(key)),
  removed: [...before.keys()].filter((key) => !after.has(key)),
  kept: [...after.keys()].filter((key) => before.has(key)),
});

const ref = (edge: GraphEdge): EdgeRef => ({ from: edge.from, to: edge.to });

export const diffGraphs = (before: ArchGraph, after: ArchGraph): GraphDiff => {
  const nodesBefore = new Map(before.nodes.map((node) => [node.name, node]));
  const nodesAfter = new Map(after.nodes.map((node) => [node.name, node]));
  const nodes = keyDiff(nodesBefore, nodesAfter);
  const edgesBefore = specEdges(before);
  const edgesAfter = specEdges(after);
  const edges = keyDiff(edgesBefore, edgesAfter);
  const flows = keyDiff(
    new Map(Object.entries(before.flows)),
    new Map(Object.entries(after.flows)),
  );
  const diff = {
    nodes: {
      added: nodes.added,
      removed: nodes.removed,
      moved: nodes.kept
        .filter((name) => nodesBefore.get(name)!.layer !== nodesAfter.get(name)!.layer)
        .map((name) => ({
          name,
          from: nodesBefore.get(name)!.layer,
          to: nodesAfter.get(name)!.layer,
        })),
      changed: nodes.kept
        .map((name) => ({
          name,
          fields: changedFields(nodesBefore.get(name)!, nodesAfter.get(name)!),
        }))
        .filter((change) => change.fields.length > 0),
    },
    edges: {
      added: edges.added.map((key) => ref(edgesAfter.get(key)!)),
      removed: edges.removed.map((key) => ref(edgesBefore.get(key)!)),
      changed: edges.kept
        .filter((key) => {
          const [left, right] = [edgesBefore.get(key)!, edgesAfter.get(key)!];
          return left.declared !== right.declared || !same(left.contracts, right.contracts);
        })
        .map((key) => ref(edgesAfter.get(key)!)),
    },
    flows: {
      added: flows.added,
      removed: flows.removed,
      changed: flows.kept.filter((name) => !same(before.flows[name], after.flows[name])),
    },
  };
  const isEmpty = [
    ...Object.values(diff.nodes),
    ...Object.values(diff.edges),
    ...Object.values(diff.flows),
  ].every((list) => list.length === 0);
  return { ...diff, isEmpty };
};

export const unionGraph = (before: ArchGraph, after: ArchGraph): ArchGraph => {
  const names = new Set(after.nodes.map((node) => node.name));
  const keys = new Set(after.edges.map(edgeKey));
  const layers = [
    ...after.layers,
    ...before.layers.filter((layer) => !after.layers.includes(layer)),
  ];
  return {
    ...after,
    layers,
    nodes: [...after.nodes, ...before.nodes.filter((node) => !names.has(node.name))],
    edges: [
      ...after.edges,
      ...[...specEdges(before).values()].filter((edge) => !keys.has(edgeKey(edge))),
    ],
    flows: { ...before.flows, ...after.flows },
    flowSteps: { ...before.flowSteps, ...after.flowSteps },
  };
};

const markOf = <T>(groups: readonly [DiffMark, ReadonlySet<T>][], key: T): DiffMark =>
  groups.find(([, members]) => members.has(key))?.[0] ?? "kept";

/** The diff mark of every module and edge: the one model every renderer draws a change from. */
export const diffStyles = (
  diff: GraphDiff,
): PaintStyles & { box: (node: GraphNode) => DiffMark; line: (edge: GraphEdge) => DiffMark } => {
  const nodes: [DiffMark, ReadonlySet<string>][] = [
    ["added", new Set(diff.nodes.added)],
    ["removed", new Set(diff.nodes.removed)],
    ["moved", new Set(diff.nodes.moved.map((move) => move.name))],
    ["changed", new Set(diff.nodes.changed.map((change) => change.name))],
  ];
  const edges: [DiffMark, ReadonlySet<string>][] = [
    ["added", new Set(diff.edges.added.map(edgeKey))],
    ["removed", new Set(diff.edges.removed.map(edgeKey))],
    ["changed", new Set(diff.edges.changed.map(edgeKey))],
  ];
  return {
    box: (node) => markOf(nodes, node.name),
    line: (edge) => markOf(edges, edgeKey(edge)),
  };
};
