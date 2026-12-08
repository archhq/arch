import type { Impact, Patch, PlanTask } from "@arch/schema";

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

export const sampleImpact: Impact = {
  specOnly: false,
  violations: { added: [], resolved: [], kept: 2 },
  files: [{ file: "src/a.ts", from: "a", to: "b", reasons: ["moves from a to b"] }],
  modules: { added: [], removed: [], renamed: [], moved: [], depsChanged: ["a"] },
  summary: "+0 violations, 0 resolved, 1 file to change, 1 module changed",
};
