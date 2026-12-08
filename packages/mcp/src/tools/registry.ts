import type { z } from "zod";
import type { ToolReply } from "./define-tool.ts";
import { getSpecTool } from "./get-spec-tool.ts";
import { proposeSpecTool } from "./propose-spec-tool.ts";
import { reportEdgesTool } from "./report-edges-tool.ts";

export const TOOLS = {
  get_spec: getSpecTool,
  report_edges: reportEdgesTool,
  propose_spec: proposeSpecTool,
} as const;

export type ToolName = keyof typeof TOOLS;

export const TOOL_NAMES = Object.keys(TOOLS) as ToolName[];

export const isToolName = (name: string): name is ToolName => Object.hasOwn(TOOLS, name);

export type ToolInput<N extends ToolName> = z.infer<(typeof TOOLS)[N]["input"]>;

export type ToolHandlers = { [N in ToolName]?: (input: ToolInput<N>) => Promise<ToolReply> };

export type ToolSession = {
  tools: readonly ToolName[];
  call(name: ToolName, input: unknown): Promise<ToolReply>;
};
