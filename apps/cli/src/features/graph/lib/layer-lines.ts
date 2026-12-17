import type { ArchGraph, GraphEdge } from "@arch/graph";
import { plural } from "@/shared/lib/format.ts";
import { type TextLine, type TextRun, plainLine } from "@/shared/lib/text-runs.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";
import { STATUS_COLORS } from "./edge-label.ts";
import { type LayerGroup, groupIndexOf } from "./layer-groups.ts";
import { touches } from "./module-panel-rows.ts";

const INDENT = "    ";
const LABEL_WIDTH = 10;

export const violationsOfLayer = (graph: ArchGraph, group: LayerGroup) =>
  graph.violations.filter((violation) =>
    group.nodes.some((name) => touches(graph, name, violation)),
  );

const names = (edges: readonly GraphEdge[], pick: (edge: GraphEdge) => string): TextRun[] =>
  edges.length === 0
    ? [{ text: "none", color: theme.muted }]
    : edges.flatMap((edge, index) => {
        const color = STATUS_COLORS[edge.status];
        const mark = edge.status === "violation" ? glyphs.failed : "";
        return [
          ...(index > 0 ? [{ text: ", " }] : []),
          { text: `${pick(edge)}${mark}`, ...(color ? { color } : {}) },
        ];
      });

const field = (label: string, runs: TextRun[]): TextRun[] => [
  { text: `${INDENT}${label.padEnd(LABEL_WIDTH)}`, color: theme.muted },
  ...runs,
];

const cardLines = (graph: ArchGraph, name: string, isSelected: boolean): TextLine[] => {
  const node = graph.nodes.find((candidate) => candidate.name === name)!;
  const uses = graph.edges.filter((edge) => edge.from === name);
  const usedBy = graph.edges.filter((edge) => edge.to === name);
  const broken = graph.violations.filter((violation) => touches(graph, name, violation));
  const contracts = [
    ...node.provides.map((contract) => `provides ${contract}`),
    ...node.consumes.map((contract) => `consumes ${contract}`),
  ];
  const head: TextRun[] = [
    {
      text: `  ${isSelected ? glyphs.cursor : " "} ${node.name}`,
      bold: true,
      ...(isSelected ? { color: theme.selected } : {}),
    },
    { text: `  ${node.path} · ${plural(node.files, "file")}`, color: theme.muted },
  ];
  const extra: TextRun[][] = [
    ...(contracts.length > 0 ? [field("contracts", [{ text: contracts.join(" · ") }])] : []),
    ...(broken.length > 0
      ? [
          field("breaks", [
            {
              text: broken.map((violation) => violation.rule).join(", "),
              color: theme.error,
            },
          ]),
        ]
      : []),
  ];
  return [
    { key: `module-${name}`, runs: head },
    {
      key: `uses-${name}`,
      runs: field(
        "uses",
        names(uses, (edge) => edge.to),
      ),
    },
    {
      key: `used-by-${name}`,
      runs: field(
        "used by",
        names(usedBy, (edge) => edge.from),
      ),
    },
    ...extra.map((runs, index) => ({ key: `extra-${name}-${index}`, runs })),
  ];
};

const stripLine = (graph: ArchGraph, group: LayerGroup, isOpen: boolean, width: number) => {
  const broken = violationsOfLayer(graph, group).length;
  const summary = [
    plural(group.nodes.length, "module"),
    ...(broken > 0 ? [`${glyphs.failed} ${plural(broken, "violation")}`] : []),
  ].join(" · ");
  const title = `${isOpen ? "▾" : "▸"} ${group.layer}`;
  const rule = isOpen
    ? ` ${"─".repeat(Math.max(0, width - title.length - summary.length - 4))} `
    : "  ";
  return {
    key: `layer-${group.layer}`,
    runs: [
      { text: title, bold: true, ...(isOpen ? { color: theme.accent } : { color: theme.muted }) },
      { text: rule, color: theme.muted },
      { text: summary, color: broken > 0 ? theme.error : theme.muted },
    ],
  };
};

export const layerLines = (
  graph: ArchGraph,
  groups: readonly LayerGroup[],
  selected: string,
  width: number,
): TextLine[] => {
  const open = groupIndexOf(groups, selected);
  return groups.flatMap((group, index) => {
    const isOpen = index === open;
    const strip = stripLine(graph, group, isOpen, width);
    if (!isOpen) return [strip];
    return [
      strip,
      ...group.nodes.flatMap((name, position) => [
        ...cardLines(graph, name, name === selected),
        ...(position < group.nodes.length - 1 ? [plainLine(`gap-${name}`, "")] : []),
      ]),
    ];
  });
};
