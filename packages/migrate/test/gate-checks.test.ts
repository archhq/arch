import type { Violation } from "@arch/schema";
import { describe, expect, it } from "vitest";
import {
  assembleGate,
  checkCommands,
  checkFiles,
  checkRegressions,
  checkScan,
  checkTaskRules,
} from "../src/index.ts";

const task = { id: "T3", files: ["src/app/lobby/**"], ruleIds: ["via-contracts"] };

const violation = (
  rule: string,
  file: string,
  line: number,
  to = "src/infra/storage/db.ts",
): Violation => ({
  id: `${rule}:x`,
  rule,
  kind: "onlyThroughContracts",
  severity: "error",
  message: "lobby uses storage without a contract",
  why: "modules talk through contracts",
  evidence: [{ kind: "edge", file, line, to, text: `import { db } from "${to}"` }],
});

describe("checkFiles", () => {
  it("passes when every changed file belongs to the task", () => {
    expect(checkFiles(task, ["src/app/lobby/index.ts"])).toMatchObject({
      id: "files",
      ok: true,
      summary: "1 file changed, all allowed",
    });
  });

  it("names the files outside the task, and never lets arch's own files change", () => {
    const result = checkFiles({ ...task, files: ["src/**", "arch/**"] }, [
      "src/app/lobby/index.ts",
      "arch/spec.js",
      "arch/facts.json",
    ]);

    expect(result.ok).toBe(false);
    expect(result.summary).toBe("2 files changed outside the task");
    expect(result.details[0]).toContain("arch/spec.js: not allowed");
  });

  it("fails a file outside the globs of the task", () => {
    expect(checkFiles(task, ["src/app/session/save.ts"]).ok).toBe(false);
  });
});

describe("checkScan", () => {
  it("passes or says why not", () => {
    expect(checkScan({ ok: true }).ok).toBe(true);
    expect(checkScan({ ok: false, error: "rate limited" })).toMatchObject({
      ok: false,
      details: ["rate limited"],
    });
  });
});

describe("checkTaskRules", () => {
  it("passes when the task names no rules", () => {
    expect(
      checkTaskRules({ ...task, ruleIds: [] }, [violation("x", "src/app/lobby/a.ts", 1)]).ok,
    ).toBe(true);
  });

  it("fails on a violation of a named rule in the task's files, with its evidence", () => {
    const result = checkTaskRules(task, [violation("via-contracts", "src/app/lobby/index.ts", 4)]);

    expect(result.ok).toBe(false);
    expect(result.details).toEqual([
      'via-contracts: lobby uses storage without a contract (src/app/lobby/index.ts:4  import { db } from "src/infra/storage/db.ts")',
    ]);
  });

  it("leaves violations of other rules and in other files to other tasks", () => {
    const result = checkTaskRules(task, [
      violation("no-cycles", "src/app/lobby/index.ts", 4),
      violation("via-contracts", "src/app/session/save.ts", 3),
    ]);

    expect(result.ok).toBe(true);
  });

  it("counts a violation on a file and ignores one that is only about the spec", () => {
    const fileViolation: Violation = {
      ...violation("via-contracts", "x", 1),
      evidence: [{ kind: "file", file: "src/app/lobby/index.ts" }],
    };
    const specViolation: Violation = {
      ...violation("via-contracts", "x", 1),
      evidence: [{ kind: "spec", path: "modules.lobby" }],
    };

    expect(checkTaskRules(task, [fileViolation]).ok).toBe(false);
    expect(checkTaskRules(task, [specViolation]).ok).toBe(true);
  });
});

describe("checkRegressions", () => {
  it("does not count a violation that only moved to another line", () => {
    const result = checkRegressions(
      [violation("via-contracts", "src/app/session/save.ts", 3)],
      [violation("via-contracts", "src/app/session/save.ts", 9)],
    );

    expect(result.ok).toBe(true);
  });

  it("fails on a violation in a file that had none, and on one more in a file that had one", () => {
    const old = violation("via-contracts", "src/app/session/save.ts", 3);

    expect(
      checkRegressions([old], [old, violation("via-contracts", "src/app/lobby/a.ts", 1)]).ok,
    ).toBe(false);
    const more = checkRegressions(
      [old],
      [old, violation("via-contracts", "src/app/session/save.ts", 8)],
    );
    expect(more).toMatchObject({
      ok: false,
      summary: "1 new violation anywhere in the repository",
    });
  });

  it("passes when violations were fixed", () => {
    expect(checkRegressions([violation("via-contracts", "src/a.ts", 1)], []).ok).toBe(true);
  });

  it("tells file and spec evidence apart by what they are about", () => {
    const onFile: Violation = {
      ...violation("mapping", "x", 1),
      evidence: [{ kind: "file", file: "src/new.ts" }],
    };
    const onSpec: Violation = {
      ...violation("contracts", "x", 1),
      evidence: [{ kind: "spec", path: "contracts.A" }],
    };

    expect(checkRegressions([], [onFile, onSpec]).details).toHaveLength(2);
    expect(checkRegressions([onFile, onSpec], [onFile, onSpec]).ok).toBe(true);
  });
});

describe("checkCommands", () => {
  const outcome = (id: string, exitCode: number | null, output = "", timedOut = false) => ({
    id,
    run: `pnpm ${id}`,
    exitCode,
    output,
    timedOut,
  });

  it("passes when every command exits 0", () => {
    expect(checkCommands([outcome("types", 0), outcome("tests", 0)]).summary).toBe(
      "2 commands passed",
    );
  });

  it("shows the tail of the output of every command that failed, and says when one timed out", () => {
    const result = checkCommands([
      outcome("types", 1, "a\nTS2345: wrong"),
      outcome("tests", null, "", true),
    ]);

    expect(result.summary).toBe("types, tests failed");
    expect(result.details).toEqual([
      "types: pnpm types exited with 1",
      "  a",
      "  TS2345: wrong",
      "tests: pnpm tests timed out",
      "  ",
    ]);
  });

  it("cuts a long list of details", () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      violation("via-contracts", `src/app/lobby/f${index}.ts`, 1),
    );

    const result = checkTaskRules(task, many);

    expect(result.details).toHaveLength(21);
    expect(result.details.at(-1)).toBe("… and 10 more");
  });
});

describe("assembleGate", () => {
  it("passes with no feedback when every check passed", () => {
    expect(assembleGate([checkScan({ ok: true })])).toMatchObject({ passed: true, feedback: "" });
  });

  it("collects what failed into the feedback of the fix role", () => {
    const gate = assembleGate([
      checkScan({ ok: true }),
      checkTaskRules(task, [violation("via-contracts", "src/app/lobby/index.ts", 4)]),
    ]);

    expect(gate.passed).toBe(false);
    expect(gate.feedback).toBe(
      "The task did not pass arch's checks:\n- rules: 1 violation of the task's rules remain in its files\n    via-contracts: lobby uses storage without a contract (src/app/lobby/index.ts:4  import { db } from \"src/infra/storage/db.ts\")",
    );
  });
});
