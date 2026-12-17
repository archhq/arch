import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Patch, Spec } from "@arch/schema";
import { applyPatch, loadSpec, writeSpecFile } from "@arch/spec";
import { openStore, projectStatePath } from "@arch/store";
import { type FixtureRepo, discordPokerRepo, withDeliberateViolation } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { type TestEnv, fakeProvidersJson, testContext } from "./helpers.ts";
import { createPokerProject, writeTruthfulFacts } from "./poker-project.ts";

let t: TestEnv;
let repo: FixtureRepo;
afterEach(() => {
  t?.cleanup();
  repo?.cleanup();
});

const changePatch = {
  rationale: "engine gets its own module",
  ops: [
    { op: "addModule", name: "engine", layer: "domain", path: "src/domain/poker/engine.ts" },
    { op: "setPath", name: "poker", path: "src/domain/poker/{contracts,deck}.ts" },
    {
      op: "addRule",
      rule: { id: "lobby-alone", forbid: { from: "lobby", to: "poker" }, why: "lobby lists" },
    },
  ],
};

const task = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Task ${id}`,
  goal: "does it",
  files: ["src/app/lobby/**"],
  ...extra,
});
const goodPlan = {
  tasks: [
    task("T1", { title: "Split the engine", files: ["src/domain/poker/engine.ts"] }),
    task("T2", { title: "Lobby stops using poker", dependsOn: ["T1"], ruleIds: ["lobby-alone"] }),
  ],
};
const badPlan = { tasks: [task("T1", { files: ["src/nothing.ts"] })] };

const planRun = (...plans: object[]) => ({
  match: { kind: "plan" as const },
  calls: [
    { tool: "get_spec", args: {} },
    { tool: "check_rules", args: {} },
    ...plans.map((args) => ({ tool: "submit_plan", args })),
  ],
  message: "planned",
});

const setUp = async (...runs: ReturnType<typeof planRun>[]) => {
  repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
  writeTruthfulFacts(repo);
  t = testContext({ cwd: repo.root });
  fakeProvidersJson(t);
  t.script({ runs });
  const specPath = join(repo.root, "arch", "spec.js");
  const before = await loadSpec(specPath);
  if (!before.ok) throw new Error("spec");
  const applied = applyPatch(before.spec, Patch.parse(changePatch));
  if (!applied.ok) throw new Error("patch");
  await writeSpecFile(specPath, before.spec, applied.spec);
  return applied.spec;
};

const latestMigration = async () => {
  const store = openStore(projectStatePath(repo.root));
  try {
    const migration = await store.migrations.latest();
    return migration && { migration, tasks: await store.tasks.listByMigration(migration.id) };
  } finally {
    store.close();
  }
};

describe("arch plan", () => {
  it("sends a bad plan back, keeps the good one as a planned migration and stages the new spec", async () => {
    const after = await setUp(planRun(badPlan, goodPlan));

    expect(await t.run("plan")).toBe(0);

    expect(t.stdout()).toContain("✓ Planned 2 tasks on branch arch/migrate-");
    expect(t.stdout()).toContain("T2  Lobby stops using poker  (after T1)");
    const planned = await latestMigration();
    expect(planned?.migration).toMatchObject({ status: "planned" });
    expect(planned?.tasks.map((entry) => [entry.key, entry.status])).toEqual([
      ["T1", "pending"],
      ["T2", "pending"],
    ]);
    const staged = join(repo.root, ".arch", "migrations", planned!.migration.id, "spec.js");
    expect(existsSync(staged)).toBe(true);
    const loaded = await loadSpec(staged);
    expect(loaded.ok && Spec.parse(loaded.spec)).toEqual(after);
    const calls = t.fakes.flatMap((fake) => fake.calls).filter((call) => call.task.kind === "plan");
    expect(calls[0]!.task.prompt).toContain("1. create module engine in layer domain");
    expect(calls[0]!.task.access).toBe("read");
  });

  it("stores the tasks in the order they run, however the agent listed them", async () => {
    await setUp(planRun({ tasks: [...goodPlan.tasks].reverse() }));

    expect(await t.run("plan")).toBe(0);

    expect((await latestMigration())?.tasks.map((entry) => entry.key)).toEqual(["T1", "T2"]);
  });

  it("gives up after three plans that do not pass and lists the last problems", async () => {
    await setUp(planRun(badPlan, badPlan, badPlan, goodPlan));

    expect(await t.run("plan")).toBe(1);

    expect(t.stderr()).toContain(
      "arch: the plan agent did not submit a valid plan after 3 attempts",
    );
    expect(t.stderr()).toContain("task T1 lists src/nothing.ts, which does not exist");
    expect(await latestMigration()).toBeUndefined();
  });

  it("prints the prompt without running an agent", async () => {
    await setUp();

    expect(await t.run("plan", "--print")).toBe(0);

    expect(t.stdout()).toContain("You plan how to change the code");
    expect(t.stdout()).toContain("1. create module engine in layer domain");
    expect(t.fakes.flatMap((fake) => fake.calls)).toEqual([]);
    expect(await latestMigration()).toBeUndefined();
  });

  it("prints the task prompts of a stored plan, not the planning prompt", async () => {
    await setUp(planRun(goodPlan));
    expect(await t.run("plan")).toBe(0);
    const calls = t.fakes.flatMap((fake) => fake.calls).length;

    expect(await t.run("plan", "--print")).toBe(0);

    const printed = t.stdout().slice(t.stdout().indexOf("Migration on branch"));
    expect(printed).toContain("===== T1: Split the engine =====");
    expect(printed).toContain("Task T2 of 2 (2 to run)");
    expect(printed).toContain("Files you may change: src/domain/poker/engine.ts");
    expect(printed).not.toContain("You plan how to change the code");
    expect(t.fakes.flatMap((fake) => fake.calls)).toHaveLength(calls);
  });

  it("has nothing to plan when the spec is the one at HEAD", async () => {
    repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
    writeTruthfulFacts(repo);
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);

    expect(await t.run("plan")).toBe(0);

    expect(t.stdout()).toContain("Nothing to migrate: arch/spec.js is the same as at HEAD.");
  });

  it("needs facts", async () => {
    await setUp();
    const { rmSync } = await import("node:fs");
    rmSync(join(repo.root, "arch", "facts.json"));

    expect(await t.run("plan")).toBe(1);

    expect(t.stderr()).toContain("arch: planning needs arch/facts.json");
    expect(readFileSync(join(repo.root, "arch", "spec.js"), "utf8")).toContain("engine");
  });
});

describe("arch plan --fix", () => {
  const fixPlan = {
    tasks: [
      task("T1", {
        title: "Poker stops using storage",
        files: ["src/domain/poker/engine.ts"],
        ruleIds: ["domain-pure", "layers", "via-contracts"],
      }),
    ],
  };

  it("plans the violations the code already has when the spec did not change", async () => {
    repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
    writeTruthfulFacts(repo);
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    t.script({ runs: [planRun(fixPlan)] });

    expect(await t.run("plan")).toBe(0);
    expect(t.stdout()).toContain("Nothing to migrate: arch/spec.js is the same as at HEAD.");

    expect(await t.run("plan", "--fix")).toBe(0);

    expect(t.stdout()).toContain("✓ Planned 1 task on branch arch/migrate-");
    expect(t.stdout()).toContain("Run arch migrate to start.");
    const calls = t.fakes.flatMap((fake) => fake.calls).filter((call) => call.task.kind === "plan");
    expect(calls[0]!.task.prompt).toContain("3 existing violations to fix");
    expect((await latestMigration())?.tasks.map((entry) => entry.key)).toEqual(["T1"]);
  });

  it("says when there is nothing wrong either", async () => {
    repo = createPokerProject(discordPokerRepo);
    writeTruthfulFacts(repo);
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);

    expect(await t.run("plan", "--fix")).toBe(0);

    expect(t.stdout()).toContain("Nothing to migrate: the code already matches the spec.");
    expect(await latestMigration()).toBeUndefined();
  });
});
