import { afterEach, describe, expect, it } from "vitest";
import {
  type MigrationReport,
  finishMigration,
  formatReportMarkdown,
  formatReportText,
  runTasks,
} from "../src/index.ts";
import {
  type Engine,
  done,
  plan,
  setUpEngine,
  task,
  writeIn,
  FIXED_A,
  FIXED_B,
} from "./engine-fixture.ts";

let engine: Engine;
afterEach(() => {
  engine?.cleanup();
  engine = undefined as never;
});

const fixA = (request: { cwd: string }) => {
  writeIn(request.cwd, "src/app/a.ts", FIXED_A);
  return done();
};
const fixB = (request: { cwd: string }) => {
  writeIn(request.cwd, "src/app/b.ts", FIXED_B);
  return done();
};

const finish = async (): Promise<MigrationReport> => {
  const ctx = engine.context();
  return finishMigration(ctx, await runTasks(ctx));
};

describe("finishMigration", () => {
  it("marks a finished migration done and counts the violations it removed", async () => {
    engine = await setUpEngine(plan(task("T1"), task("T2", { files: ["src/app/b.ts"] })), {
      runs: [fixA, fixB],
    });

    const report = await finish();

    expect(report).toMatchObject({
      status: "done",
      attempts: 2,
      violations: { before: 2, after: 0, remaining: [] },
      staleFiles: [],
      blocked: [],
    });
    expect(report.summary).toBe("2 of 2 tasks committed, 2 attempts, violations 2 → 0");
    expect(report.usage.inputTokens).toBe(20);
    expect(report.tasks.map((row) => [row.key, row.status, row.attempts])).toEqual([
      ["T1", "committed", 1],
      ["T2", "committed", 1],
    ]);
    const stored = await engine.store.migrations.get(engine.migrationId);
    expect(stored).toMatchObject({ status: "done", summary: report.summary });
    expect(stored?.finishedAt).not.toBeNull();
    expect(engine.events.at(-1)).toMatchObject({ type: "migration.finished", status: "done" });
  });

  it("pauses a migration that stopped, and names the tasks that never ran", async () => {
    engine = await setUpEngine(plan(task("T1"), task("T2", { dependsOn: ["T1"] })), {
      runs: [() => done(), () => done()],
    });

    const report = await finish();

    expect(report).toMatchObject({ status: "paused", blocked: ["T2"], violations: { before: 2 } });
    expect(report.violations.after).toBe(2);
    expect(report.violations.remaining[0]).toContain("app-no-infra");
    expect((await engine.store.migrations.get(engine.migrationId))?.finishedAt).toBeNull();
  });

  it("says when the facts of the branch do not match its files", async () => {
    engine = await setUpEngine(plan(task("T1")), {
      runs: [
        (request) => {
          writeIn(request.cwd, "src/app/a.ts", FIXED_A);
          return done();
        },
      ],
    });
    const ctx = engine.context();
    const progress = await runTasks(ctx);
    writeIn(engine.worktree, "src/app/c.ts", "export const c = 1;\n");

    const report = await finishMigration(ctx, progress);

    expect(report.staleFiles).toEqual(["src/app/c.ts"]);
  });
});

describe("report formats", () => {
  const report: MigrationReport = {
    migrationId: "m1",
    branch: "arch/migrate-0007",
    baseSha: "abc",
    status: "done",
    summary: "2 of 2 tasks committed, 3 attempts, violations 2 → 0",
    tasks: [
      {
        key: "T1",
        title: "Split | engine",
        status: "committed",
        attempts: 1,
        commitSha: "1234567890",
        durationMs: 42_000,
      },
      {
        key: "T2",
        title: "Lobby",
        status: "committed",
        attempts: 2,
        commitSha: null,
        durationMs: null,
      },
    ],
    attempts: 3,
    usage: { inputTokens: 12_000, outputTokens: 6_400, cachedInputTokens: 0 },
    durationMs: 231_000,
    violations: { before: 2, after: 0, remaining: [] },
    staleFiles: [],
    blocked: [],
  };

  it("prints a short text for the terminal", () => {
    expect(formatReportText(report)).toBe(
      [
        "Migration on branch arch/migrate-0007: done · 2 of 2 tasks committed, 3 attempts, violations 2 → 0 · 18k tokens · 3m51s",
        "  T1  committed Split | engine",
        "  T2  committed Lobby  (2 attempts)",
        "Review the branch, then merge it: git merge arch/migrate-0007",
        "",
      ].join("\n"),
    );
  });

  it("prints markdown for a pull request, with the pipe in a title escaped", () => {
    const markdown = formatReportMarkdown(report);

    expect(markdown).toContain("# arch migration `arch/migrate-0007`");
    expect(markdown).toContain("| T1 | Split \\| engine | committed | 1 | `1234567` |");
    expect(markdown).toContain("Violations: 2 → 0");
  });

  it("tells how to resume a migration that did not finish, and what is left", () => {
    const paused: MigrationReport = {
      ...report,
      status: "paused",
      blocked: ["T3"],
      staleFiles: ["a.ts"],
      violations: { before: 2, after: 1, remaining: ["rule: msg (a.ts:1)"] },
    };

    const text = formatReportText(paused);
    const markdown = formatReportMarkdown(paused);

    expect(text).toContain("Violations left:\n  rule: msg (a.ts:1)");
    expect(text).toContain("Facts are stale for 1 files");
    expect(text).toContain("arch migrate --resume m1");
    expect(markdown).toContain("Blocked: T3");
    expect(markdown).toContain("- rule: msg (a.ts:1)");
  });
});
