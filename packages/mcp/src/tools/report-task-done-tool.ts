import { TaskReport } from "@arch/schema";
import { defineTool } from "./define-tool.ts";

export const reportTaskDoneTool = defineTool({
  name: "report_task_done",
  description:
    "Say that the task is done, with a short summary of what you changed. arch then scans the changed files and runs its checks; if one fails you get the evidence and a chance to fix it.",
  input: TaskReport,
  isReadOnly: false,
});
