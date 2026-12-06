import type { Patch, PlanTask } from "@arch/schema";

export const samplePatch: Patch = {
  rationale: "split storage",
  ops: [{ op: "removeModule", name: "storage" }],
};

export const planTask = (id: string, extra: Partial<PlanTask> = {}): PlanTask => ({
  id,
  title: `Task ${id}`,
  goal: "lobby uses TableStore",
  ruleIds: ["via-contracts"],
  resolves: [{ from: "src/app/lobby/index.ts", line: 4 }],
  files: ["src/app/lobby/**"],
  dependsOn: [],
  ...extra,
});
