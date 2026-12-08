import { type ArchGraph, type FlowStep, stepMarker } from "@arch/graph";
import type { PanelRow } from "@/shared/lib/panel-row.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";

type Explain = (step: FlowStep, graph: ArchGraph) => string;

const EXPLANATIONS: Record<FlowStep["evidence"]["kind"], Explain> = {
  runtime: (step, graph) => {
    const outside = [step.from, step.to].filter(
      (name) => !graph.nodes.some((node) => node.name === name),
    );
    const verb = outside.length === 1 ? "is" : "are";
    return `${outside.join(" and ")} ${verb} not a module: a runtime step, nothing to check in the code`;
  },
  edge: (step) => `the code has a dependency between ${step.from} and ${step.to}`,
  contract: (step) =>
    `${step.message.split("(")[0]} is a method of ${step.evidence.contract}, but no edge between them was found yet`,
  event: (step) =>
    `${step.message.split("(")[0]} is an event of ${step.evidence.contract}, but no edge between them was found yet`,
  missing: (step) =>
    `no import or call between ${step.from} and ${step.to}, and no contract they share names "${step.message.split("(")[0]}"`,
};

export const stepPanelRows = (graph: ArchGraph, step: FlowStep | undefined): PanelRow[] => {
  if (!step) return [];
  const edges = graph.edges.filter(
    (edge) =>
      (edge.from === step.from && edge.to === step.to) ||
      (edge.from === step.to && edge.to === step.from),
  );
  const isMissing = step.evidence.kind === "missing";
  return [
    { key: "title", text: `${step.index + 1}. ${step.text}`, bold: true },
    {
      key: "marker",
      text: `  ${stepMarker(step)}: ${EXPLANATIONS[step.evidence.kind](step, graph)}`,
      ...(isMissing ? { color: theme.warning } : {}),
    },
    ...edges.flatMap((edge) =>
      edge.evidence.map((evidence, index) => ({
        key: `evidence-${edge.from}-${edge.to}-${index}`,
        text: `  ${edge.from} ${glyphs.arrow} ${edge.to}  ${evidence.from}:${evidence.line}  ${evidence.text.trim()}`,
        target: { file: evidence.from, line: evidence.line },
      })),
    ),
  ];
};
