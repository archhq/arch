import { z } from "zod";
import { Name, RepoPath } from "./names.ts";
import { addDuplicateIssues } from "./unique.ts";

export const MAX_PLAN_TASKS = 100;

export const TaskId = z.string().regex(/^T[0-9]+$/, "use 'T' and a number, like T3");
export type TaskId = z.infer<typeof TaskId>;

export const EdgeRef = z.strictObject({
  from: RepoPath,
  line: z.number().int().min(1),
});
export type EdgeRef = z.infer<typeof EdgeRef>;

export const PlanTask = z.strictObject({
  id: TaskId,
  title: z.string().min(1).max(120),
  goal: z.string().min(1).max(1000),
  ruleIds: z.array(Name).default([]),
  resolves: z.array(EdgeRef).default([]),
  files: z.array(RepoPath).min(1),
  dependsOn: z.array(TaskId).default([]),
});
export type PlanTask = z.infer<typeof PlanTask>;

export const Plan = z
  .strictObject({ tasks: z.array(PlanTask).min(1).max(MAX_PLAN_TASKS) })
  .superRefine((plan, ctx) => {
    const ids = plan.tasks.map((task) => task.id);
    addDuplicateIssues(ctx, ids, ["tasks"], "task id", ["id"]);
    plan.tasks.forEach((task, taskIndex) => {
      task.dependsOn.forEach((dependency, dependencyIndex) => {
        const isKnown = ids.includes(dependency) && dependency !== task.id;
        if (isKnown) return;
        ctx.addIssue({
          code: "custom",
          path: ["tasks", taskIndex, "dependsOn", dependencyIndex],
          message:
            dependency === task.id
              ? `task ${task.id} depends on itself`
              : `task ${task.id} depends on unknown task "${dependency}"`,
        });
      });
    });
  });
export type Plan = z.infer<typeof Plan>;
export type PlanInput = z.input<typeof Plan>;
