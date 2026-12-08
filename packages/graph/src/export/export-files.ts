import type { ArchGraph } from "../model/build-graph.ts";
import { flowD2, moduleD2 } from "./to-d2.ts";
import { flowMermaid, moduleMermaid } from "./to-mermaid.ts";

export const EXPORT_FORMATS = ["mermaid", "d2"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export type ExportFile = { path: string; content: string };

type Writer = {
  extension: string;
  modules: (graph: ArchGraph) => string;
  flow: (graph: ArchGraph, flow: string) => string;
};

const WRITERS: Record<ExportFormat, Writer> = {
  mermaid: { extension: "mmd", modules: moduleMermaid, flow: flowMermaid },
  d2: { extension: "d2", modules: moduleD2, flow: flowD2 },
};

const SAFE_FILE = /[^A-Za-z0-9._-]/g;

export const exportFiles = (graph: ArchGraph, format: ExportFormat): ExportFile[] => {
  const writer = WRITERS[format];
  return [
    { path: `modules.${writer.extension}`, content: writer.modules(graph) },
    ...Object.keys(graph.flowSteps)
      .sort()
      .map((flow) => ({
        path: `flows/${flow.replace(SAFE_FILE, "_")}.${writer.extension}`,
        content: writer.flow(graph, flow),
      })),
  ];
};
