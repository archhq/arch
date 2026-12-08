import type { StepEvidenceKind } from "@arch/rules";
import { stepMarker } from "../flows/layout-sequence.ts";
import type { ArchGraph, EdgeStatus, FlowStep, GraphEdge } from "../model/build-graph.ts";
import { DIFF_COLORS, isDiffMark } from "../diff/diff-colors.ts";
import type { PaintStyles } from "../layout/layout-graph.ts";
import type { DiffMark } from "../layout/paint-grid.ts";
import { quoteLabel, safeId } from "./ids.ts";

const INDENT = "  ";

const LINKS: Record<EdgeStatus, string> = {
  ok: "-->",
  contract: "-->",
  undeclared: "-->",
  unbacked: "-.->",
  violation: "-.->",
};

const LINK_STYLES: Record<EdgeStatus, string | undefined> = {
  ok: undefined,
  contract: "stroke:#2f6fdb",
  undeclared: "stroke:#b03ab0",
  unbacked: "stroke:#999999",
  violation: "stroke:#d0312d,stroke-width:2px",
};

const edgeLabel = (edge: GraphEdge): string | undefined => {
  if (edge.status === "violation") return edge.violations.map((id) => id.split(":")[0]).join(", ");
  if (edge.contracts.length > 0) return edge.contracts.join(", ");
  return undefined;
};

const nodeId = (name: string): string => `m_${safeId(name)}`;

const DIFF_CLASSES: Record<DiffMark, string> = {
  added: `stroke:${DIFF_COLORS.added},stroke-width:3px`,
  removed: `stroke:${DIFF_COLORS.removed},stroke-width:2px,stroke-dasharray:5 4`,
  moved: `stroke:${DIFF_COLORS.moved},stroke-width:3px`,
  changed: `stroke:${DIFF_COLORS.changed},stroke-width:3px`,
  kept: `stroke:${DIFF_COLORS.kept},color:${DIFF_COLORS.kept}`,
};

const linkStyle = (mark: DiffMark): string =>
  `stroke:${DIFF_COLORS[mark]}${mark === "kept" ? "" : ",stroke-width:2px"}`;

/** Diff marks become classes on modules and link styles on edges, in the colors of DIFF_COLORS. */
export const moduleMermaid = (graph: ArchGraph, paint: PaintStyles = {}): string => {
  const lines = ["flowchart TB"];
  for (const layer of [...graph.layers].reverse()) {
    const nodes = graph.nodes.filter((node) => node.layer === layer);
    if (nodes.length === 0) continue;
    lines.push(`${INDENT}subgraph l_${safeId(layer)}[${quoteLabel(layer)}]`);
    for (const node of nodes)
      lines.push(`${INDENT}${INDENT}${nodeId(node.name)}[${quoteLabel(node.name)}]`);
    lines.push(`${INDENT}end`);
  }
  const styles: string[] = [];
  graph.edges.forEach((edge, index) => {
    const label = edgeLabel(edge);
    const mark = paint.line?.(edge);
    const diffMark = mark !== undefined && isDiffMark(mark) ? mark : undefined;
    const link = diffMark ? (diffMark === "removed" ? "-.->" : "-->") : LINKS[edge.status];
    lines.push(
      `${INDENT}${nodeId(edge.from)} ${link}${label ? `|${quoteLabel(label)}|` : ""} ${nodeId(edge.to)}`,
    );
    const style = diffMark ? linkStyle(diffMark) : LINK_STYLES[edge.status];
    if (style) styles.push(`${INDENT}linkStyle ${index} ${style}`);
  });
  const marks = graph.nodes.flatMap((node) => {
    const mark = paint.box?.(node);
    return mark !== undefined && isDiffMark(mark) ? [[node.name, mark] as const] : [];
  });
  const used = [...new Set(marks.map(([, mark]) => mark))].sort();
  const classes = [
    ...used.map((mark) => `${INDENT}classDef ${mark} ${DIFF_CLASSES[mark]}`),
    ...marks.map(([name, mark]) => `${INDENT}class ${nodeId(name)} ${mark}`),
  ];
  return `${[...lines, ...styles, ...classes].join("\n")}\n`;
};

const ARROWS: Record<StepEvidenceKind, string> = {
  runtime: "->>",
  edge: "->>",
  contract: "->>",
  event: "-)",
  missing: "--x",
};

const sequenceText = (text: string): string => text.replace(/[;#]/g, " ").trim();

const stepLine = (step: FlowStep): string =>
  `${INDENT}${safeId(step.from)}${ARROWS[step.evidence.kind]}${safeId(step.to)}: ${sequenceText(step.message)} [${stepMarker(step)}]`;

export const flowMermaid = (graph: ArchGraph, flow: string): string => {
  const steps = graph.flowSteps[flow] ?? [];
  const modules = new Set(graph.nodes.map((node) => node.name));
  const participants = [...new Set(steps.flatMap((step) => [step.from, step.to]))];
  const lines = [
    "sequenceDiagram",
    ...participants.map(
      (name) =>
        `${INDENT}${modules.has(name) ? "participant" : "actor"} ${safeId(name)} as ${sequenceText(name)}`,
    ),
    ...steps.map(stepLine),
  ];
  return `${lines.join("\n")}\n`;
};
