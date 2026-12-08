import type { GraphDiff } from "./diff-graphs.ts";

/** The change set in words; the terminal, the page and the exports all list these lines. */
export const changeLines = (diff: GraphDiff): string[] => [
  ...diff.nodes.added.map((name) => `module ${name} added`),
  ...diff.nodes.removed.map((name) => `module ${name} removed`),
  ...diff.nodes.moved.map((move) => `module ${move.name} moved from ${move.from} to ${move.to}`),
  ...diff.nodes.changed.map(
    (change) => `module ${change.name} changed: ${change.fields.join(", ")}`,
  ),
  ...diff.edges.added.map((edge) => `dependency ${edge.from} → ${edge.to} added`),
  ...diff.edges.removed.map((edge) => `dependency ${edge.from} → ${edge.to} removed`),
  ...diff.edges.changed.map((edge) => `dependency ${edge.from} → ${edge.to} changed`),
  ...diff.flows.added.map((name) => `flow ${name} added`),
  ...diff.flows.removed.map((name) => `flow ${name} removed`),
  ...diff.flows.changed.map((name) => `flow ${name} changed`),
];
