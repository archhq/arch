import type { PlanInput } from "@arch/schema";
import { Plan } from "@arch/schema";
import { describe, expect, it } from "vitest";
import { buildPlanPrompt, checkPlan } from "../src/index.ts";
import { changeOf, pokerFacts } from "./fixture.ts";

const knownFiles = Object.keys(pokerFacts.files);

const change = () =>
  changeOf([
    { op: "addModule", name: "engine", layer: "domain", path: "src/domain/poker/engine.ts" },
    { op: "setPath", name: "poker", path: "src/domain/poker/{contracts,deck}.ts" },
    {
      op: "addRule",
      rule: { id: "lobby-alone", forbid: { from: "lobby", to: "poker" }, why: "lobby lists" },
    },
  ]);

const task = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Task ${id}`,
  goal: "does it",
  files: ["src/app/lobby/**"],
  ...extra,
});

const full = (): PlanInput => ({
  tasks: [
    task("T1", { files: ["src/domain/poker/engine.ts"], ruleIds: ["via-contracts"] }),
    task("T2", { dependsOn: ["T1"], ruleIds: ["lobby-alone"] }),
  ],
});

const check = (plan: PlanInput, files = knownFiles) => {
  const { after, impact } = change();
  return checkPlan({ plan: Plan.parse(plan), after, impact, knownFiles: files });
};

describe("checkPlan", () => {
  it("accepts a plan that owns every changed file and edge, and orders it", () => {
    expect(check(full())).toEqual({ ok: true, order: ["T1", "T2"] });
  });

  it("runs a dependency first even when the plan lists it later", () => {
    const plan = { tasks: [...full().tasks].reverse() };

    expect(check(plan)).toEqual({ ok: true, order: ["T1", "T2"] });
  });

  it("rejects tasks that wait for each other", () => {
    const plan = {
      tasks: [task("T1", { dependsOn: ["T2"] }), task("T2", { dependsOn: ["T1"] })],
    };

    const result = check(plan);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues[0]).toBe(
      "tasks T1, T2 depend on each other; break the cycle",
    );
  });

  it("names a rule the spec does not have", () => {
    const plan = { tasks: [...full().tasks, task("T3", { ruleIds: ["nope"] })] };

    const result = check(plan);

    expect(!result.ok && result.issues).toContain(
      'task T3 names rule "nope", which the spec does not have',
    );
  });

  it("rejects a file that does not exist, and a glob that matches nothing", () => {
    const plan = {
      tasks: [...full().tasks, task("T3", { files: ["src/gone.ts", "src/nothing/**"] })],
    };

    const result = check(plan);

    expect(!result.ok && result.issues).toEqual(
      expect.arrayContaining([
        "task T3 lists src/gone.ts, which does not exist",
        "task T3 lists src/nothing/**, which matches no file",
      ]),
    );
  });

  it("lets a task own files under a module that does not exist yet", () => {
    const { after, impact } = changeOf([
      { op: "addModule", name: "extras", layer: "domain", path: "src/domain/extras" },
    ]);
    const plan = Plan.parse({ tasks: [task("T1", { files: ["src/domain/extras/**"] })] });

    expect(checkPlan({ plan, after, impact, knownFiles }).ok).toBe(true);
  });

  it("says which violation and which file nobody owns", () => {
    const result = check({ tasks: [task("T1", { files: ["src/app/lobby/**"] })] });

    expect(!result.ok && result.issues).toEqual(
      expect.arrayContaining([
        expect.stringContaining("via-contracts is broken at src/domain/poker/engine.ts"),
        "src/domain/poker/engine.ts has to change (moves from poker to engine; breaks via-contracts: engine uses poker without a contract between them or a declared dependency) and no task owns it",
      ]),
    );
  });

  it("counts an edge as covered when a task resolves it by file and line", () => {
    const { impact } = change();
    const edge = impact.violations.added
      .flatMap((violation) => violation.evidence)
      .find((evidence) => evidence.kind === "edge" && evidence.file.startsWith("src/domain"))!;
    const plan = {
      tasks: [
        task("T1", {
          files: ["src/domain/poker/engine.ts"],
          resolves: [
            { from: (edge as { file: string }).file, line: (edge as { line: number }).line },
          ],
        }),
        task("T2", { files: ["src/app/lobby/**"] }),
      ],
    };

    expect(check(plan).ok).toBe(true);
  });
});

describe("buildPlanPrompt", () => {
  it("lists the operations in order, and the reason a plan was rejected", () => {
    const { operations, impact } = change();

    const prompt = buildPlanPrompt({ operations, impact, feedback: "- task T1 lists a.ts" });

    expect(prompt).toContain(
      "1. create module engine in layer domain at src/domain/poker/engine.ts",
    );
    expect(prompt).toContain("2. move 1 file(s) from poker to engine");
    expect(prompt).toContain("Your previous plan was rejected:\n- task T1 lists a.ts");
  });

  it("says when nothing is derived", () => {
    const { impact } = change();

    expect(buildPlanPrompt({ operations: [], impact })).toContain("(nothing is derived;");
  });
});
