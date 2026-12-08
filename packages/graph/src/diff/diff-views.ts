import { type GraphLayout, type PaintStyles, layoutGraph } from "../layout/layout-graph.ts";
import type { ArchGraph } from "../model/build-graph.ts";
import { changeLines } from "./change-lines.ts";
import { type GraphDiff, diffGraphs, diffStyles, unionGraph } from "./diff-graphs.ts";

export const DIFF_MODES = ["together", "before", "after"] as const;
export type DiffMode = (typeof DIFF_MODES)[number];

export type DiffSide = { graph: ArchGraph; layout: GraphLayout; styles: PaintStyles };

export type DiffViews = { diff: GraphDiff; lines: string[] } & Record<DiffMode, DiffSide>;

/** The change between two graphs, laid out three ways with the same marks. */
export const diffViews = (before: ArchGraph, after: ArchGraph): DiffViews => {
  const diff = diffGraphs(before, after);
  const styles = diffStyles(diff);
  const union = unionGraph(before, after);
  const side = (graph: ArchGraph): DiffSide => ({ graph, layout: layoutGraph(graph), styles });
  return {
    diff,
    lines: changeLines(diff),
    together: side(union),
    before: side(before),
    after: side(after),
  };
};
