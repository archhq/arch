import { type Cases, type Impact, type MigrationOp, match } from "@arch/schema";

export const PLAN_SYSTEM_PROMPT = `You plan how to change the code of a repository so that it matches its new architecture spec, for arch, a tool that checks architecture without AI. You never change code or the spec; you hand in a plan.
Read the spec with get_spec, the real dependencies with get_facts and the violations the new spec has on the current code with check_rules.
A plan is a list of small tasks. Each task has an id (T1, T2, …), a short title, a goal that says what is true when it is done, the ids of the rules it must satisfy, the edges it resolves (file and line of the violating import or call), the files it may change (paths or globs), and the tasks it depends on.
Order tasks so that what others need comes first: create new modules and contracts, then move files and rewire edges, then delete what nothing uses. A task must leave the code building. Keep a task to one module or one contract where you can. Do not add tasks the changes do not need.
Every violation edge must be resolved by a task, and every file that has to change must be owned by one. Submit the plan with submit_plan. If arch rejects it, fix what it lists and call submit_plan again.`;

const OPERATION_LINES: Cases<"kind", MigrationOp, string> = {
  createModule: (op) => `create module ${op.module} in layer ${op.layer} at ${op.path}`,
  addContract: (op) =>
    `add contract ${op.contract}${op.owner ? ` owned by layer ${op.owner}` : ""}`,
  moveFiles: (op) =>
    `move ${op.files.length} file(s) from ${op.from ?? "no module"} to ${op.to ?? "no module"}: ${op.files.join(", ")}`,
  rewire: (op) =>
    `rewire ${op.module}: ${op.edges.map((edge) => `${edge.from}:${edge.line}`).join(", ")} (${op.reason})`,
  removeModule: (op) => `remove module ${op.module}`,
};

export const describeOperation = (op: MigrationOp): string => match(op, "kind", OPERATION_LINES);

export type PlanPromptInput = {
  operations: readonly MigrationOp[];
  impact: Impact;
  feedback?: string;
};

export const buildPlanPrompt = ({ operations, impact, feedback }: PlanPromptInput): string => {
  const sections = [
    `The code has to match the spec. On the current code: ${impact.summary}.`,
    `What has to happen to the code, in order:\n${
      operations.length > 0
        ? operations.map((op, index) => `${index + 1}. ${describeOperation(op)}`).join("\n")
        : "(nothing is derived; read the violations)"
    }`,
    ...(feedback ? [`Your previous plan was rejected:\n${feedback}`] : []),
    "Submit the plan with submit_plan.",
  ];
  return `${sections.join("\n\n")}\n`;
};
