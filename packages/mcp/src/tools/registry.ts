import type { z } from "zod";
import type { ToolReply } from "./define-tool.ts";
import { askUserTool, checkRulesTool, getFactsTool, proposeSpecPatchTool } from "./edit-tools.ts";
import { getSpecTool } from "./get-spec-tool.ts";
import { proposeSpecTool } from "./propose-spec-tool.ts";
import { reportEdgesTool } from "./report-edges-tool.ts";
import { reportTaskDoneTool } from "./report-task-done-tool.ts";
import { submitPlanTool } from "./submit-plan-tool.ts";

export const TOOLS = {
  get_spec: getSpecTool,
  report_edges: reportEdgesTool,
  propose_spec: proposeSpecTool,
  get_facts: getFactsTool,
  check_rules: checkRulesTool,
  propose_spec_patch: proposeSpecPatchTool,
  ask_user: askUserTool,
  submit_plan: submitPlanTool,
  report_task_done: reportTaskDoneTool,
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
