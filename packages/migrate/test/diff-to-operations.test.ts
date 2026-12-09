import { describe, expect, it } from "vitest";
import { diffToOperations } from "../src/index.ts";
import { changeOf } from "./fixture.ts";

describe("diffToOperations", () => {
  it("creates a module, moves its files and rewires what breaks the new rule", () => {
    const { operations } = changeOf([
      { op: "addModule", name: "engine", layer: "domain", path: "src/domain/poker/engine.ts" },
      { op: "setPath", name: "poker", path: "src/domain/poker/{contracts,deck}.ts" },
      {
        op: "addRule",
        rule: { id: "lobby-alone", forbid: { from: "lobby", to: "poker" }, why: "lobby lists" },
      },
    ]);

    expect(operations.map((op) => op.kind)).toEqual([
      "createModule",
      "moveFiles",
      "rewire",
      "rewire",
    ]);
    expect(operations[0]).toMatchObject({ module: "engine", layer: "domain", patchOp: 0 });
    expect(operations[1]).toMatchObject({
      from: "poker",
      to: "engine",
      files: ["src/domain/poker/engine.ts"],
      patchOp: 0,
    });
    expect(operations[2]).toMatchObject({ module: "engine", patchOp: 0 });
    expect(operations[3]).toMatchObject({ module: "lobby", patchOp: null });
    expect(operations[3]).toMatchObject({ resolves: [expect.stringContaining("lobby-alone|")] });
  });

  it("adds a contract before anything that uses it, with its owner", () => {
    const { operations } = changeOf([
      { op: "addContract", name: "TableStore", owner: "application", methods: ["load"] },
      { op: "removeModule", name: "discord" },
    ]);

    expect(operations.map((op) => op.kind)).toEqual(["addContract", "moveFiles", "removeModule"]);
    expect(operations).toEqual([
      expect.objectContaining({
        kind: "addContract",
        contract: "TableStore",
        owner: "application",
        patchOp: 0,
      }),
      expect.objectContaining({ kind: "moveFiles", from: "discord", to: null, patchOp: 1 }),
      expect.objectContaining({ kind: "removeModule", module: "discord", patchOp: 1 }),
    ]);
  });

  it("gives a contract without an owner a null owner", () => {
    const { operations } = changeOf([{ op: "addContract", name: "Clock", methods: ["now"] }]);

    expect(operations).toEqual([expect.objectContaining({ kind: "addContract", owner: null })]);
  });

  it("has nothing to do for a rename", () => {
    expect(changeOf([{ op: "renameModule", name: "poker", newName: "cards" }]).operations).toEqual(
      [],
    );
  });

  it("does not rewire anything without facts", () => {
    const { operations } = changeOf(
      [
        { op: "addModule", name: "engine", layer: "domain", path: "src/domain/poker/engine.ts" },
        { op: "addRule", rule: { id: "r", forbid: { from: "lobby", to: "poker" } } },
      ],
      false,
    );

    expect(operations.map((op) => op.kind)).toEqual(["createModule"]);
  });

  it("links operations to no patch op when the spec was edited by hand", () => {
    const change = changeOf([{ op: "addContract", name: "Clock", methods: ["now"] }]);

    expect(
      diffToOperations({ before: change.before, after: change.after, impact: change.impact })[0],
    ).toMatchObject({ patchOp: null });
  });
});
