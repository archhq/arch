import { describe, expect, it } from "vitest";
import { MigrationTask, Proposal, Run, TaskAttempt } from "../src/index.ts";

const run = {
  id: "r1",
  kind: "scan",
  provider: "claude",
  model: null,
  status: "running",
  inputTokens: 0,
  cachedInputTokens: 0,
  outputTokens: 0,
  summary: null,
  startedAt: 1,
  finishedAt: null,
};

describe("Run", () => {
  it("accepts a running scan", () => {
    expect(Run.parse(run).kind).toBe("scan");
  });

  it("rejects a status that does not exist", () => {
    expect(Run.safeParse({ ...run, status: "stuck" }).success).toBe(false);
  });

  it("rejects negative token counts", () => {
    expect(Run.safeParse({ ...run, inputTokens: -1 }).success).toBe(false);
  });
});

describe("Proposal", () => {
  it("keeps a typed impact, or none", () => {
    const base = {
      id: "p1",
      runId: null,
      prompt: "split storage",
      patch: { rationale: "r", ops: [{ op: "removeModule", name: "storage" }] },
      status: "pending",
      createdAt: 1,
      decidedAt: null,
    };

    expect(Proposal.parse({ ...base, impact: null }).impact).toBeNull();
    const impact = {
      specOnly: true,
      violations: { added: [], resolved: [], kept: 0 },
      files: [],
      modules: { added: ["bots"], removed: [], renamed: [], moved: [], depsChanged: [] },
      summary: "no facts yet, so no violations or files, 1 module changed",
    };
    expect(Proposal.parse({ ...base, impact }).impact).toEqual(impact);
    expect(Proposal.safeParse({ ...base, impact: { files: 9 } }).success).toBe(false);
  });
});

describe("MigrationTask", () => {
  it("requires a task key in the form T3", () => {
    const task = {
      id: "t1",
      migrationId: "m1",
      key: "3",
      position: 0,
      title: "a",
      goal: "b",
      ruleIds: [],
      files: ["src/**"],
      dependsOn: [],
      resolves: [],
      status: "pending",
      commitSha: null,
      startedAt: null,
      finishedAt: null,
    };

    expect(MigrationTask.safeParse(task).success).toBe(false);
    expect(MigrationTask.safeParse({ ...task, key: "T3" }).success).toBe(true);
  });
});

describe("TaskAttempt", () => {
  it("numbers attempts from 1", () => {
    const attempt = {
      id: "a1",
      taskId: "t1",
      runId: null,
      number: 0,
      role: "fix",
      status: "failed",
      feedback: null,
      gate: null,
      agentSessionId: null,
      startedAt: 1,
      finishedAt: null,
    };

    expect(TaskAttempt.safeParse(attempt).success).toBe(false);
    expect(TaskAttempt.safeParse({ ...attempt, number: 1 }).success).toBe(true);
  });
});
