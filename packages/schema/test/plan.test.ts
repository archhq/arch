import { describe, expect, it } from "vitest";
import { Plan, TaskId } from "../src/index.ts";
import { issuesOf } from "./issues-of.ts";

const task = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Task ${id}`,
  goal: "lobby uses TableStore instead of storage",
  files: ["src/app/lobby/**"],
  ...extra,
});

describe("Plan", () => {
  it("accepts tasks that depend on earlier ones", () => {
    const plan = Plan.parse({
      tasks: [task("T1"), task("T2", { dependsOn: ["T1"], ruleIds: ["via-contracts"] })],
    });

    expect(plan.tasks[1]?.dependsOn).toEqual(["T1"]);
    expect(plan.tasks[0]).toMatchObject({ dependsOn: [], ruleIds: [], resolves: [] });
  });

  it("keeps the edges a task resolves", () => {
    const plan = Plan.parse({
      tasks: [task("T1", { resolves: [{ from: "src/app/lobby/index.ts", line: 4 }] })],
    });

    expect(plan.tasks[0]?.resolves).toEqual([{ from: "src/app/lobby/index.ts", line: 4 }]);
  });

  it("rejects a repeated task id", () => {
    expect(issuesOf(Plan, { tasks: [task("T1"), task("T1")] })).toEqual([
      'tasks[1].id: duplicate task id "T1"',
    ]);
  });

  it("rejects a dependency on a task that does not exist", () => {
    expect(issuesOf(Plan, { tasks: [task("T1", { dependsOn: ["T9"] })] })).toEqual([
      'tasks[0].dependsOn[0]: task T1 depends on unknown task "T9"',
    ]);
  });

  it("rejects a task that depends on itself", () => {
    expect(issuesOf(Plan, { tasks: [task("T1", { dependsOn: ["T1"] })] })).toEqual([
      "tasks[0].dependsOn[0]: task T1 depends on itself",
    ]);
  });

  it("rejects a task with no files it may change", () => {
    expect(Plan.safeParse({ tasks: [task("T1", { files: [] })] }).success).toBe(false);
  });

  it("rejects a file pattern that leaves the repository", () => {
    expect(Plan.safeParse({ tasks: [task("T1", { files: ["../other/**"] })] }).success).toBe(false);
  });

  it("rejects a plan with no tasks", () => {
    expect(Plan.safeParse({ tasks: [] }).success).toBe(false);
  });

  it.each(["T1", "T42"])("accepts the task id %s", (id) => {
    expect(TaskId.safeParse(id).success).toBe(true);
  });

  it.each(["t1", "T", "3", "T-1"])("rejects the task id %s", (id) => {
    expect(TaskId.safeParse(id).success).toBe(false);
  });
});
