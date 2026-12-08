import type { PaintStyles } from "../layout/layout-graph.ts";
import type { ArchGraph } from "../model/build-graph.ts";
import { flowD2, moduleD2 } from "./to-d2.ts";
import { flowMermaid, moduleMermaid } from "./to-mermaid.ts";

export const EXPORT_FORMATS = ["mermaid", "d2"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export type ExportFile = { path: string; content: string };

type Writer = {
  extension: string;
  modules: (graph: ArchGraph, paint?: PaintStyles) => string;
  flow: (graph: ArchGraph, flow: string) => string;
};

const WRITERS: Record<ExportFormat, Writer> = {
  mermaid: { extension: "mmd", modules: moduleMermaid, flow: flowMermaid },
  d2: { extension: "d2", modules: moduleD2, flow: flowD2 },
};

const SAFE_FILE = /[^A-Za-z0-9._-]/g;

/** The module diagram uses `paint` (diff marks, for example); flows are drawn from `flowsFrom`. */
export const exportFiles = (
  graph: ArchGraph,
  format: ExportFormat,
  paint: PaintStyles = {},
  flowsFrom: ArchGraph = graph,
): ExportFile[] => {
  const writer = WRITERS[format];
  return [
    { path: `modules.${writer.extension}`, content: writer.modules(graph, paint) },
    ...Object.keys(flowsFrom.flowSteps)
      .sort()
      .map((flow) => ({
        path: `flows/${flow.replace(SAFE_FILE, "_")}.${writer.extension}`,
        content: writer.flow(flowsFrom, flow),
      })),
  ];
};
