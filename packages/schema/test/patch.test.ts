import { describe, expect, it } from "vitest";
import { MAX_PATCH_OPS, Patch, PatchOp } from "../src/index.ts";
import { issuesOf } from "./issues-of.ts";

const documentedPatch = {
  rationale: "Збереження столів окремо; session більше не залежить від infra",
  ops: [
    {
      op: "addContract",
      name: "TableStore",
      owner: "application",
      methods: ["load", "save", "listOpen"],
    },
    {
      op: "addModule",
      name: "persistence",
      layer: "infra",
      path: "src/infra/persistence",
      provides: ["TableStore"],
    },
    { op: "setDeps", module: "lobby", consumes: ["GameEngine", "TableStore"] },
    { op: "removeModule", name: "storage" },
    {
      op: "addRule",
      rule: {
        id: "session-no-infra",
        forbid: { from: "session", to: "infra" },
        why: "сесія гри не знає, де лежать дані",
      },
    },
  ],
};

const everyOp = [
  { op: "addModule", name: "m", layer: "domain", path: "src/m" },
  { op: "removeModule", name: "m" },
  { op: "moveModule", name: "m", layer: "infra" },
  { op: "renameModule", name: "m", newName: "n" },
  { op: "setPath", name: "m", path: "src/n" },
  { op: "addContract", name: "C", methods: ["go"] },
  { op: "updateContract", name: "C", events: ["done"] },
  { op: "removeContract", name: "C" },
  { op: "setDeps", module: "m", provides: ["C"] },
  { op: "addFlow", name: "f", steps: ["a → b: go"] },
  { op: "updateFlow", name: "f", steps: ["a → b: stop"] },
  { op: "removeFlow", name: "f" },
  { op: "addRule", rule: { id: "r", noCycles: true } },
  { op: "removeRule", id: "r" },
  { op: "setInfra", name: "db", kind: "sqlite", usedBy: ["m"] },
  { op: "removeInfra", name: "db" },
];

describe("Patch", () => {
  it("accepts the documented example", () => {
    const patch = Patch.parse(documentedPatch);

    expect(patch.ops.map((op) => op.op)).toEqual([
      "addContract",
      "addModule",
      "setDeps",
      "removeModule",
      "addRule",
    ]);
  });

  it.each(everyOp)("accepts the $op operation", (op) => {
    expect(PatchOp.safeParse(op).success).toBe(true);
  });

  it("fills module defaults on addModule", () => {
    const op = PatchOp.parse(everyOp[0]);

    expect(op).toMatchObject({ deps: [], provides: [], consumes: [] });
  });

  it("names the valid operations for an unknown one", () => {
    const issues = issuesOf(Patch, { rationale: "r", ops: [{ op: "dropTable" }] });

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/^ops\[0\]\.op: Invalid discriminator value\. Expected 'addModule'/);
  });

  it.each([
    { op: "updateContract", name: "C" },
    { op: "setDeps", module: "m" },
  ])("rejects $op without a field to change", (op) => {
    expect(issuesOf(Patch, { rationale: "r", ops: [op] })).toEqual([
      "ops[0]: set at least one field to change",
    ]);
  });

  it("rejects extra fields on an operation", () => {
    expect(
      issuesOf(Patch, { rationale: "r", ops: [{ op: "removeModule", name: "m", force: true }] }),
    ).toEqual(['ops[0]: Unrecognized key: "force"']);
  });

  it("accepts a patch with no operations: the spec is right and the code has to change", () => {
    expect(issuesOf(Patch, { rationale: "the code imports notify", ops: [] })).toEqual([]);
  });

  it("rejects a patch with too many operations", () => {
    const ops = Array.from({ length: MAX_PATCH_OPS + 1 }, () => everyOp[1]);

    expect(Patch.safeParse({ rationale: "r", ops }).success).toBe(false);
  });

  it("requires a rationale", () => {
    expect(Patch.safeParse({ rationale: "", ops: [everyOp[1]] }).success).toBe(false);
  });
});
