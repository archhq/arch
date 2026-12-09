import { describe, expect, it } from "vitest";
import { GateResult, MigrationOp, TaskReport } from "../src/index.ts";

describe("MigrationOp", () => {
  it("accepts a move of files between modules", () => {
    const op = MigrationOp.parse({
      kind: "moveFiles",
      patchOp: 1,
      resolves: [],
      from: "storage",
      to: "persistence",
      files: ["src/infra/storage/db.ts"],
    });

    expect(op.kind).toBe("moveFiles");
  });

  it("rejects an operation without files to move", () => {
    const result = MigrationOp.safeParse({
      kind: "moveFiles",
      patchOp: null,
      resolves: [],
      from: null,
      to: "persistence",
      files: [],
    });

    expect(result.success).toBe(false);
  });

  it("rejects a kind it does not know", () => {
    expect(MigrationOp.safeParse({ kind: "explode", patchOp: null, resolves: [] }).success).toBe(
      false,
    );
  });
});

describe("GateResult", () => {
  it("fills empty details", () => {
    const gate = GateResult.parse({
      passed: false,
      checks: [{ id: "rules", name: "rules", ok: false, summary: "1 violation" }],
      feedback: "fix it",
    });

    expect(gate.checks[0]?.details).toEqual([]);
  });
});

describe("TaskReport", () => {
  it("needs a summary", () => {
    expect(TaskReport.safeParse({ summary: "" }).success).toBe(false);
  });
});
