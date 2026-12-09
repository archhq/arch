import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readProjectSources, writeFacts } from "@arch/facts";
import { ArchConfig } from "@arch/schema";
import { openStore, projectStatePath } from "@arch/store";
import { type FixtureRepo, createFixtureRepo, gitTestEnv, importEdgesOf } from "@arch/testkit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type TestEnv, fakeProvidersJson, testContext } from "./helpers.ts";

let t: TestEnv;
let repo: FixtureRepo;
beforeEach(() => {
  for (const [key, value] of Object.entries(gitTestEnv())) {
    if (key.startsWith("GIT_")) vi.stubEnv(key, value);
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  t?.cleanup();
  repo?.cleanup();
});

const exportDefault = (value: unknown) => `export default ${JSON.stringify(value, null, 2)};\n`;
const baseSpec = {
  name: "tiny",
  layers: { order: ["app", "infra"], direction: "inward" },
  modules: {
    ui: { layer: "app", path: "src/app" },
    db: { layer: "infra", path: "src/infra" },
  },
};
const newSpec = {
  ...baseSpec,
  rules: [{ id: "app-no-infra", forbid: { from: "ui", to: "db" }, why: "app talks to ports" }],
};
const config = { scan: { include: ["src/**"] } };
const FIXED_A = "export const a = 1;\n";
const FIXED_B = "export const b = 2;\n";

const planTask = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Make ${id} independent`,
  goal: "stop importing infra",
  ruleIds: ["app-no-infra"],
  files: ["src/app/a.ts"],
  ...extra,
});

const planRun = (...tasks: object[]) => ({
  match: { kind: "plan" as const },
  calls: [{ tool: "submit_plan", args: { tasks } }],
});
const fix = (file: string, content: string, summary = "done") => ({
  match: { kind: "migrate" as const },
  writes: { [file]: content },
  calls: [{ tool: "report_task_done", args: { summary } }],
});
const report = (summary: string) => ({ tool: "report_task_done", args: { summary } });
const scanRun = (...paths: string[]) => ({
  match: { kind: "scan" as const },
  calls: [
    {
      tool: "report_edges",
      args: { files: paths.map((path) => ({ path, edges: [] })) },
    },
  ],
});

const setUp = (...runs: object[]) => {
  repo = createFixtureRepo({
    ".gitignore": ".arch\n",
    "arch/spec.js": exportDefault(baseSpec),
    "arch/arch.config.js": exportDefault(config),
    "src/app/a.ts": 'import { db } from "../infra/db.ts";\nexport const a = db;\n',
    "src/app/b.ts": 'import { db } from "../infra/db.ts";\nexport const b = db;\n',
    "src/infra/db.ts": "export const db = 1;\n",
  });
  const sources = readProjectSources(repo.root, ArchConfig.parse(config));
  writeFacts(join(repo.root, "arch", "facts.json"), {
    version: 1,
    scannedWith: { provider: "agent", model: null },
    files: Object.fromEntries(sources.files.map((file) => [file.path, { hash: file.hash }])),
    edges: sources.files.flatMap((file) =>
      importEdgesOf(file.path, file.content).map((edge) => ({ from: file.path, ...edge })),
    ),
  });
  repo.commit("facts");
  writeFileSync(join(repo.root, "arch", "spec.js"), exportDefault(newSpec));
  t = testContext({ cwd: repo.root });
  fakeProvidersJson(t);
  t.script({ runs });
};

const latest = async () => {
  const store = openStore(projectStatePath(repo.root));
  try {
    const migration = await store.migrations.latest();
    return {
      migration: migration!,
      tasks: await store.tasks.listByMigration(migration!.id),
    };
  } finally {
    store.close();
  }
};

const branchLog = (branch: string) => repo.git("log", "--format=%s", `${branch}`).split("\n");

describe("arch plan then arch migrate", () => {
  it("moves the code in a branch of its own, task by task, and leaves the checkout alone", async () => {
    setUp(
      planRun(planTask("T1"), planTask("T2", { files: ["src/app/b.ts"], dependsOn: ["T1"] })),
      fix("src/app/a.ts", FIXED_A, "a is free of infra"),
      scanRun("src/app/a.ts"),
      fix("src/app/b.ts", FIXED_B),
      scanRun("src/app/b.ts"),
    );
    const planExit = await t.run("plan");
    expect([planExit, t.stderr()]).toEqual([0, expect.any(String)]);
    const before = repo.git("status", "--porcelain");
    const specBefore = readFileSync(join(repo.root, "arch", "spec.js"), "utf8");

    const exit = await t.run("migrate");

    expect(t.stderr()).toContain("✓ T1 committed");
    expect(t.stderr()).toContain("✓ T2 committed");
    expect(exit).toBe(0);
    const { migration, tasks } = await latest();
    expect(migration).toMatchObject({ status: "done" });
    expect(tasks.map((task) => task.status)).toEqual(["committed", "committed"]);
    expect(branchLog(migration.branch).slice(0, 3)).toEqual([
      "refactor(arch): Make T2 independent",
      "refactor(arch): Make T1 independent",
      "chore(arch): move arch/spec.js to the new architecture",
    ]);
    expect(repo.git("status", "--porcelain")).toBe(before);
    expect(readFileSync(join(repo.root, "arch", "spec.js"), "utf8")).toBe(specBefore);
    expect(repo.git("show", `${migration.branch}:src/app/a.ts`)).toBe(FIXED_A.trimEnd());
    expect(t.stdout()).toContain("Migration on branch");
    expect(t.stdout()).toContain("violations 2 → 0");
    expect(t.stdout()).toContain(`git merge ${migration.branch}`);
    const report = readFileSync(
      join(repo.root, ".arch", "migrations", migration.id, "report.md"),
      "utf8",
    );
    expect(report).toContain("| T1 | Make T1 independent | committed | 1 |");
    const calls = t.fakes.flatMap((fake) => fake.calls);
    const migrateCall = calls.find((call) => call.task.kind === "migrate")!;
    expect(migrateCall.task.access).toBe("write");
    expect(migrateCall.task.cwd).toBe(migration.worktreePath);
    expect(migrateCall.task.prompt).toContain("Task T1 of 2");
  });

  it("stops when a task keeps failing, outside a terminal, and --resume goes on from there", async () => {
    setUp(
      planRun(planTask("T1", { files: ["src/app/**"] })),
      { match: { kind: "migrate" as const }, calls: [report("looked")], repeat: true },
      { match: { kind: "fix" as const }, calls: [report("looked again")], repeat: true },
    );
    const planned = await t.run("plan");
    expect([planned, t.stderr()]).toEqual([0, expect.any(String)]);

    expect(await t.run("migrate")).toBe(1);

    expect(t.stderr()).toContain("Task T1 did not pass after 3 attempts");
    const stopped = await latest();
    expect(stopped.migration.status).toBe("paused");
    expect(stopped.tasks[0]!.status).toBe("paused");
    expect(t.stdout()).toContain(`arch migrate --resume ${stopped.migration.id}`);

    t.script({
      runs: [
        {
          match: { kind: "migrate" as const },
          writes: { "src/app/a.ts": FIXED_A, "src/app/b.ts": FIXED_B },
          calls: [report("fixed")],
        },
        scanRun("src/app/a.ts", "src/app/b.ts"),
      ],
    });
    expect(await t.run("migrate", "--resume")).toBe(0);

    const finished = await latest();
    expect(finished.migration.status).toBe("done");
    expect(finished.tasks[0]).toMatchObject({ status: "committed" });
    const store = openStore(projectStatePath(repo.root));
    try {
      const attempts = await store.attempts.listByTask(finished.tasks[0]!.id);
      expect(attempts.map((attempt) => [attempt.number, attempt.role, attempt.status])).toEqual([
        [1, "migrate", "failed"],
        [2, "fix", "failed"],
        [3, "fix", "failed"],
        [4, "migrate", "passed"],
      ]);
    } finally {
      store.close();
    }
  });

  it("refuses to run without a plan", async () => {
    setUp();

    expect(await t.run("migrate")).toBe(1);

    expect(t.stderr()).toContain("arch: there is no planned migration");
  });

  it("has nothing to resume when nothing stopped", async () => {
    setUp();

    expect(await t.run("migrate", "--resume")).toBe(1);

    expect(t.stderr()).toContain("arch: no migration to resume");
    expect(existsSync(join(repo.root, ".arch", "worktrees"))).toBe(false);
  });
});
