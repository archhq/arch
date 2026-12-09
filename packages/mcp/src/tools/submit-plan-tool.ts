import { Plan } from "@arch/schema";
import { defineTool } from "./define-tool.ts";

export const submitPlanTool = defineTool({
  name: "submit_plan",
  description:
    "Submit the migration plan: tasks with an id, title, goal, rule ids, the edges they resolve, the files they may change and the tasks they depend on. arch checks it and answers what to fix; call it again with the fixed plan until it is accepted.",
  input: Plan,
  isReadOnly: false,
});
