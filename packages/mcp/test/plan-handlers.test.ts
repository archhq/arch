import { describe, expect, it } from "vitest";
import { createPlanHandlers } from "../src/index.ts";

const plan = {
  tasks: [
    {
      id: "T1",
      title: "Add TableStore",
      goal: "TableStore exists",
      ruleIds: [],
      resolves: [],
      files: ["src/app/**"],
      dependsOn: [],
    },
  ],
};

describe("createPlanHandlers", () => {
  it("accepts a plan and says it is done", async () => {
    const handlers = createPlanHandlers(() => ({
      kind: "accepted",
      notes: ["1 task"],
      subject: "plan",
    }));

    expect(await handlers.submit_plan!(plan)).toEqual({
      text: "The plan is accepted. You are done.\n1 task",
    });
  });

  it("sends the problems back and names the tool to call again", async () => {
    const handlers = createPlanHandlers(() => ({
      kind: "rejected",
      issues: ["task T1 lists a.ts, which does not exist"],
      subject: "plan",
      tool: "submit_plan",
    }));

    expect(await handlers.submit_plan!(plan)).toEqual({
      text: "The plan is rejected. Fix these and call submit_plan again:\n- task T1 lists a.ts, which does not exist",
      isError: true,
    });
  });
});
