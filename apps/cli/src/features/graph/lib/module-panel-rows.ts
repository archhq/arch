import type { ArchGraph, GraphEdge } from "@arch/graph";
import type { Violation } from "@arch/schema";
import { plural } from "@/shared/lib/format.ts";
import type { EditorTarget } from "@/shared/lib/open-editor.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";
import { STATUS_COLORS, edgeLabel } from "./edge-label.ts";

export type PanelRow = {
  key: string;
  text: string;
  color?: string;
  bold?: boolean;
  target?: EditorTarget;
};

const firstEvidence = (edge: GraphEdge): Pick<PanelRow, "target"> & { where: string } => {
  const evidence = edge.evidence[0];
  if (!evidence) return { where: "" };
  return {
    where: `  ${evidence.from}:${evidence.line}`,
    target: { file: evidence.from, line: evidence.line },
  };
};

const edgeRow = (edge: GraphEdge, isOutgoing: boolean): PanelRow => {
  const other = isOutgoing ? edge.to : edge.from;
  const { where, target } = firstEvidence(edge);
  const color = STATUS_COLORS[edge.status];
  return {
    key: `edge-${edge.from}-${edge.to}`,
    text: `  ${isOutgoing ? glyphs.arrow : glyphs.back} ${other}  ${edgeLabel(edge)}${where}`,
    ...(color ? { color } : {}),
    ...(target ? { target } : {}),
  };
};

const contractRows = (graph: ArchGraph, name: string): PanelRow[] => {
  const node = graph.nodes.find((candidate) => candidate.name === name)!;
  const outgoing = graph.edges.filter((edge) => edge.from === name);
  const consumed = node.consumes.map((contract) => {
    const backed = outgoing.some(
      (edge) => edge.contracts.includes(contract) && edge.evidence.length > 0,
    );
    const state = !graph.hasFacts ? "" : backed ? `  ${glyphs.done} confirmed` : "  no edge yet";
    return {
      key: `consumes-${contract}`,
      text: `  consumes ${contract}${state}`,
      ...(graph.hasFacts && !backed ? { color: theme.muted } : {}),
    };
  });
  const provided = node.provides.map((contract) => ({
    key: `provides-${contract}`,
    text: `  provides ${contract}`,
  }));
  return [...consumed, ...provided];
};

const SUBJECT_SEPARATOR = "+";

const touches = (graph: ArchGraph, name: string, violation: Violation): boolean => {
  const subject = violation.id.split(":")[1] ?? "";
  if (subject.split(SUBJECT_SEPARATOR).includes(name)) return true;
  return graph.edges.some(
    (edge) => (edge.from === name || edge.to === name) && edge.violations.includes(violation.id),
  );
};

const violationRows = (graph: ArchGraph, name: string): PanelRow[] =>
  graph.violations
    .filter((violation) => touches(graph, name, violation))
    .flatMap((violation) => [
      {
        key: `violation-${violation.id}`,
        text: `  ${glyphs.failed} ${violation.rule}: ${violation.message}`,
        color: theme.error,
      },
      { key: `why-${violation.id}`, text: `    why: ${violation.why}`, color: theme.muted },
      ...violation.evidence.flatMap((evidence, index) =>
        evidence.kind === "edge"
          ? [
              {
                key: `evidence-${violation.id}-${index}`,
                text: `    ${evidence.file}:${evidence.line}  ${evidence.text.trim()}`,
                target: { file: evidence.file, line: evidence.line },
              },
            ]
          : [],
      ),
    ]);

export const modulePanelRows = (graph: ArchGraph, name: string): PanelRow[] => {
  const node = graph.nodes.find((candidate) => candidate.name === name);
  if (!node) return [];
  const outgoing = graph.edges.filter((edge) => edge.from === name);
  const incoming = graph.edges.filter((edge) => edge.to === name);
  const contracts = contractRows(graph, name);
  const violations = violationRows(graph, name);
  return [
    {
      key: "title",
      text: `${node.name} · ${node.layer} · ${node.path} · ${plural(node.files, "file")}`,
      bold: true,
    },
    ...(outgoing.length > 0 ? [{ key: "uses", text: "uses", color: theme.muted }] : []),
    ...outgoing.map((edge) => edgeRow(edge, true)),
    ...(incoming.length > 0 ? [{ key: "used-by", text: "used by", color: theme.muted }] : []),
    ...incoming.map((edge) => edgeRow(edge, false)),
    ...(contracts.length > 0 ? [{ key: "contracts", text: "contracts", color: theme.muted }] : []),
    ...contracts,
    ...(violations.length > 0
      ? [{ key: "violations", text: "violations", color: theme.muted }]
      : []),
    ...violations,
  ];
};
