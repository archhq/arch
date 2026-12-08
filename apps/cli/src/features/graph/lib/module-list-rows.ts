import type { ArchGraph } from "@arch/graph";
import { type TextLine, plainLine } from "@/shared/lib/text-runs.ts";
import { glyphs, theme } from "@/shared/lib/theme.ts";
import { STATUS_COLORS } from "./edge-label.ts";

export const listOrder = (graph: ArchGraph): string[] =>
  [...graph.layers]
    .reverse()
    .flatMap((layer) =>
      graph.nodes.filter((node) => node.layer === layer).map((node) => node.name),
    );

export const moduleListLines = (graph: ArchGraph, selected: string): TextLine[] =>
  [...graph.layers].reverse().flatMap((layer) => {
    const nodes = graph.nodes.filter((node) => node.layer === layer);
    if (nodes.length === 0) return [];
    return [
      plainLine(`layer-${layer}`, layer, { color: theme.muted }),
      ...nodes.map((node) => {
        const isSelected = node.name === selected;
        const targets = graph.edges.filter((edge) => edge.from === node.name);
        return {
          key: `module-${node.name}`,
          runs: [
            {
              text: `${isSelected ? glyphs.cursor : " "} ${node.name}`,
              ...(isSelected ? { color: theme.selected, bold: true } : {}),
            },
            ...targets.flatMap((edge, index) => {
              const color = STATUS_COLORS[edge.status];
              return [
                { text: index === 0 ? `  ${glyphs.arrow} ` : ", " },
                { text: edge.to, ...(color ? { color } : {}) },
              ];
            }),
          ],
        };
      }),
    ];
  });
