import type { StepEvidenceKind } from "@arch/rules";
import { stepMarker } from "../flows/layout-sequence.ts";
import type { ArchGraph, EdgeStatus, GraphEdge } from "../model/build-graph.ts";
import { DIFF_COLORS, isDiffMark } from "../diff/diff-colors.ts";
import type { PaintStyles } from "../layout/layout-graph.ts";
import type { DiffMark } from "../layout/paint-grid.ts";
import { safeId } from "./ids.ts";

const INDENT = "  ";

const EDGE_STYLES: Record<EdgeStatus, string[]> = {
  ok: [],
  contract: ['style.stroke: "#2f6fdb"'],
  undeclared: ['style.stroke: "#b03ab0"'],
  unbacked: ['style.stroke: "#999999"', "style.stroke-dash: 3"],
  violation: ['style.stroke: "#d0312d"', "style.stroke-dash: 3", "style.stroke-width: 3"],
};

const STEP_STYLES: Record<StepEvidenceKind, string[]> = {
  runtime: [],
  edge: [],
  contract: ['style.stroke: "#2f6fdb"'],
  event: ['style.stroke: "#2f6fdb"', "style.stroke-dash: 3"],
  missing: ['style.stroke: "#d08a00"', "style.stroke-dash: 3"],
};

const d2String = (text: string): string => JSON.stringify(text);

const edgeLabel = (edge: GraphEdge): string | undefined => {
  if (edge.status === "violation") return edge.violations.map((id) => id.split(":")[0]).join(", ");
  if (edge.contracts.length > 0) return edge.contracts.join(", ");
  return undefined;
};

const block = (head: string, body: readonly string[], depth = 0): string[] => {
  const pad = INDENT.repeat(depth);
  if (body.length === 0) return [`${pad}${head}`];
  return [`${pad}${head} {`, ...body.map((line) => `${pad}${INDENT}${line}`), `${pad}}`];
};

const diffStyle = (mark: DiffMark, isBox: boolean): string[] => [
  `style.stroke: "${DIFF_COLORS[mark]}"`,
  ...(mark === "removed" ? ["style.stroke-dash: 3"] : []),
  ...(mark === "kept" ? [] : [`style.stroke-width: ${isBox ? 3 : 2}`]),
];

/** Diff marks become stroke styles on modules and edges, in the colors of DIFF_COLORS. */
export const moduleD2 = (graph: ArchGraph, paint: PaintStyles = {}): string => {
  const boxMark = (node: (typeof graph.nodes)[number]) => {
    const mark = paint.box?.(node);
    return mark !== undefined && isDiffMark(mark) ? mark : undefined;
  };
  const layerOf = new Map(graph.nodes.map((node) => [node.name, node.layer]));
  const path = (name: string) => `${safeId(layerOf.get(name)!)}.${safeId(name)}`;
  const lines = ["direction: down"];
  for (const layer of [...graph.layers].reverse()) {
    const nodes = graph.nodes.filter((node) => node.layer === layer);
    if (nodes.length === 0) continue;
    lines.push(
      ...block(`${safeId(layer)}`, [
        `label: ${d2String(layer)}`,
        ...nodes.flatMap((node) => {
          const mark = boxMark(node);
          return mark
            ? block(`${safeId(node.name)}: ${d2String(node.name)}`, diffStyle(mark, true))
            : [`${safeId(node.name)}: ${d2String(node.name)}`];
        }),
      ]),
    );
  }
  for (const edge of graph.edges) {
    const label = edgeLabel(edge);
    lines.push(
      ...block(
        `${path(edge.from)} -> ${path(edge.to)}${label ? `: ${d2String(label)}` : ""}`,
        (() => {
          const mark = paint.line?.(edge);
          return mark !== undefined && isDiffMark(mark)
            ? diffStyle(mark, false)
            : EDGE_STYLES[edge.status];
        })(),
      ),
    );
  }
  return `${lines.join("\n")}\n`;
};

export const flowD2 = (graph: ArchGraph, flow: string): string => {
  const steps = graph.flowSteps[flow] ?? [];
  const participants = [...new Set(steps.flatMap((step) => [step.from, step.to]))];
  const body = [
    "shape: sequence_diagram",
    ...participants.map((name) => `${safeId(name)}: ${d2String(name)}`),
    ...steps.flatMap((step) =>
      block(
        `${safeId(step.from)} -> ${safeId(step.to)}: ${d2String(`${step.message} [${stepMarker(step)}]`)}`,
        STEP_STYLES[step.evidence.kind],
      ),
    ),
  ];
  return `${block(safeId(flow), [`label: ${d2String(flow)}`, ...body]).join("\n")}\n`;
};
