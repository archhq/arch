import type { TaskReport } from "@arch/schema";
import type { ToolReply } from "./define-tool.ts";
import type { ToolHandlers } from "./registry.ts";

export const TASK_REPORTED =
  "Reported. arch now scans your changes and runs its checks. You are done.";

export const createTaskHandlers = (
  onReport: (report: TaskReport) => ToolReply | void,
): Pick<ToolHandlers, "report_task_done"> => ({
  report_task_done: async (report) => onReport(report) ?? { text: TASK_REPORTED },
});
