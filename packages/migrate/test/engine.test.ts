import { afterEach, describe, expect, it } from "vitest";
import { prepareResume, runTasks, taskCommitMessage } from "../src/index.ts";
import {
  FIXED_A,
  FIXED_B,
  type Engine,
  done,
  plan,
  readIn,
  setUpEngine,
  task,
  writeIn,
} from "./engine-fixture.ts";

let engine: Engine;
afterEach(() => engine?.cleanup());

const fixA = (request: { cwd: string }) => {
  writeIn(request.cwd, "src/app/a.ts", FIXED_A);
  return done("a no longer imports infra");
};
const fixB = (request: { cwd: string }) => {
  writeIn(request.cwd, "src/app/b.ts", FIXED_B);
  return done();
};
const doNothing = () => done("looked at it");

const log = () => engine.repo.git("-C", engine.worktree, "log", "--format=%s", "-n", "5");
const worktreeStatus = () => engine.repo.git("-C", engine.worktree, "status", "--porcelain");

describe("runTasks", () => {
  it("commits a task that passes its gates, with the facts and the task trailer", async () => {
    engine = await setUpEngine(plan(task("T1")), { runs: [fixA] });

    const progress = await runTasks(engine.context());

    expect(progress).toMatchObject({ completed: true, committed: ["T1"], stopped: false });
    const [stored] = await engine.tasks();
    expect(stored).toMatchObject({ status: "committed", commitSha: expect.any(String) });
    expect(engine.repo.git("-C", engine.worktree, "log", "-1", "--format=%B").trim()).toBe(
      taskCommitMessage({ migrationId: engine.migrationId, key: "T1", title: "Task T1" }),
    );
    expect(readIn(engine.worktree, "arch/facts.json")).not.toContain(
      'infra/db.ts",\n      "line": 1',
    );
    expect(worktreeStatus()).toBe("");
    expect(progress.usage).toEqual({ inputTokens: 10, outputTokens: 5, cachedInputTokens: 0 });
    expect(engine.events.map((event) => event.type)).toEqual([
      "migration.started",
      "task.started",
      "task.reported",
      "gate.stage",
      "gate.stage",
      "gate.stage",
      "gate.stage",
      "gate.result",
      "task.committed",
    ]);
    const persisted = await engine.store.events.list({ migrationId: engine.migrationId });
    expect(persisted).toHaveLength(engine.events.length);
  });

  it("gives the fix role what failed, and records both attempts", async () => {
    engine = await setUpEngine(plan(task("T1")), { runs: [doNothing, fixA] });

    const progress = await runTasks(engine.context());

    expect(progress.completed).toBe(true);
    expect(engine.requests.map((request) => request.role)).toEqual(["migrate", "fix"]);
    expect(engine.requests[1]!.prompt).toContain("The last attempt did not pass:");
    expect(engine.requests[1]!.prompt).toContain("app-no-infra");
    expect(engine.requests[1]!.prompt).toContain("src/app/a.ts:1");
    const [stored] = await engine.tasks();
    const attempts = await engine.store.attempts.listByTask(stored!.id);
    expect(attempts.map((attempt) => [attempt.number, attempt.role, attempt.status])).toEqual([
      [1, "migrate", "failed"],
      [2, "fix", "passed"],
    ]);
    expect(attempts[0]!.gate?.checks.find((check) => check.id === "rules")?.ok).toBe(false);
    expect(attempts[1]!.feedback).toBeNull();
  });

  it("fails a task that changes a file it does not own", async () => {
    engine = await setUpEngine(plan(task("T1")), {
      runs: [
        (request) => {
          fixA(request);
          writeIn(request.cwd, "src/infra/db.ts", "export const db = 2;\n");
          return done();
        },
        fixA,
      ],
    });

    await runTasks(engine.context());

    const attempts = await engine.store.attempts.listByTask((await engine.tasks())[0]!.id);
    expect(attempts[0]!.feedback).toContain("src/infra/db.ts: not allowed");
  });

  it("fails an agent that never reports, and one that fails", async () => {
    engine = await setUpEngine(plan(task("T1")), {
      runs: [
        () => ({ ...done(), report: undefined as never }),
        () => ({ ok: false, error: "rate limited", usage: done().usage }),
      ],
    });

    await runTasks(engine.context());

    const attempts = await engine.store.attempts.listByTask((await engine.tasks())[0]!.id);
    expect(attempts.map((attempt) => attempt.feedback)).toEqual([
      expect.stringContaining("the agent finished without calling report_task_done"),
      expect.stringContaining("rate limited"),
    ]);
  });

  it("fails a task whose changed files cannot be scanned", async () => {
    engine = await setUpEngine(plan(task("T1")), { runs: [fixA] });
    engine.scanFails.error = "rate limited";

    const progress = await runTasks(engine.context({ maxAttempts: 1 }));

    expect(progress.stopped).toBe(true);
    expect(engine.pauses[0]!.feedback).toContain("scan: the changed files could not be scanned");
  });

  it("fails a task whose commands fail, with the tail of their output", async () => {
    engine = await setUpEngine(plan(task("T1")), {
      runs: [fixA],
      commands: [() => ({ exitCode: 1, output: "1 test failed" })],
    });

    const progress = await runTasks(engine.context({ maxAttempts: 1, validate: true }));

    expect(progress.stopped).toBe(true);
    expect(engine.pauses[0]!.feedback).toContain("commands: tests failed");
    expect(engine.pauses[0]!.feedback).toContain("1 test failed");
  });

  it("stops and waits for the person after the last attempt, and does not retry on its own", async () => {
    engine = await setUpEngine(plan(task("T1"), task("T2", { dependsOn: ["T1"] })), {
      runs: [doNothing, doNothing],
    });

    const progress = await runTasks(engine.context());

    expect(progress).toMatchObject({ stopped: true, completed: false, blocked: ["T2"] });
    expect(engine.requests).toHaveLength(2);
    expect(engine.pauses).toHaveLength(1);
    expect(engine.pauses[0]!.attempts).toHaveLength(2);
    expect((await engine.tasks()).map((entry) => entry.status)).toEqual(["paused", "pending"]);
    expect(engine.events.at(-1)?.type).toBe("task.paused");
  });

  it("retries with the hint of the person", async () => {
    engine = await setUpEngine(plan(task("T1")), {
      runs: [doNothing, doNothing, fixA],
      decisions: [{ kind: "retry", hint: "use the Clock port" }],
    });

    const progress = await runTasks(engine.context());

    expect(progress.completed).toBe(true);
    expect(engine.requests).toHaveLength(3);
    expect(engine.requests[2]!.prompt).toContain("The user adds: use the Clock port");
    expect(engine.requests[2]!.role).toBe("fix");
  });

  it("changes the goal of a task when the person asks", async () => {
    engine = await setUpEngine(plan(task("T1")), {
      runs: [doNothing, doNothing, fixA],
      decisions: [{ kind: "change", goal: "remove the import of db from a.ts" }],
    });

    await runTasks(engine.context());

    expect(engine.requests[2]!.prompt).toContain("Goal: remove the import of db from a.ts");
    expect((await engine.tasks())[0]).toMatchObject({
      goal: "remove the import of db from a.ts",
      status: "committed",
    });
  });

  it("skips a task, throws its changes away and leaves what depends on it waiting", async () => {
    engine = await setUpEngine(
      plan(
        task("T1"),
        task("T2", { dependsOn: ["T1"], files: ["src/app/b.ts"] }),
        task("T3", { files: ["src/app/b.ts"] }),
      ),
      {
        runs: [
          (request) => {
            writeIn(
              request.cwd,
              "src/app/a.ts",
              'export const a = 3;\nimport { x } from "../infra/db.ts";\n',
            );
            return done();
          },
          doNothing,
          fixB,
        ],
        decisions: [{ kind: "skip" }],
      },
    );

    const progress = await runTasks(engine.context());

    expect(progress).toMatchObject({
      completed: false,
      stopped: false,
      committed: ["T3"],
      skipped: ["T1"],
      blocked: ["T2"],
    });
    expect(worktreeStatus()).toBe("");
    expect(readIn(engine.worktree, "src/app/a.ts")).toContain("../infra/db.ts");
    expect((await engine.tasks()).map((entry) => entry.status)).toEqual([
      "skipped",
      "pending",
      "committed",
    ]);
    expect(engine.events.some((event) => event.type === "task.skipped")).toBe(true);
  });

  it("runs a task once its dependency is committed, in the order of the plan", async () => {
    engine = await setUpEngine(
      plan(task("T1"), task("T2", { dependsOn: ["T1"], files: ["src/app/b.ts"] })),
      { runs: [fixA, fixB] },
    );

    const progress = await runTasks(engine.context());

    expect(progress.committed).toEqual(["T1", "T2"]);
    expect(log().split("\n").slice(0, 2)).toEqual([
      "refactor(arch): Task T2",
      "refactor(arch): Task T1",
    ]);
  });

  it("stops when interrupted, keeps the attempt as interrupted and leaves the task paused", async () => {
    engine = await setUpEngine(plan(task("T1")), {
      runs: [
        (request) => {
          fixA(request);
          engine.controller.abort();
          return done();
        },
      ],
    });

    const progress = await runTasks(engine.context());

    expect(progress.stopped).toBe(true);
    expect((await engine.tasks())[0]!.status).toBe("paused");
    const attempts = await engine.store.attempts.listByTask((await engine.tasks())[0]!.id);
    expect(attempts[0]).toMatchObject({ status: "failed", feedback: "interrupted" });
    expect(engine.pauses).toEqual([]);
  });

  it("waits while the person has paused, and goes on when they resume", async () => {
    engine = await setUpEngine(plan(task("T1")), { runs: [fixA] });
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let waits = 0;
    engine.ports.waitIfPaused = async () => {
      waits++;
      if (waits === 1) await held;
    };
    const running = runTasks(engine.context());
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(engine.requests).toEqual([]);
    release();

    expect((await running).completed).toBe(true);
    expect(waits).toBe(2);
  });

  it("stops after the current task when the person asks, and leaves the rest pending", async () => {
    engine = await setUpEngine(plan(task("T1"), task("T2", { files: ["src/app/b.ts"] })), {
      runs: [fixA, fixB],
    });
    engine.ports.shouldStop = () => engine.events.some((event) => event.type === "task.committed");

    const progress = await runTasks(engine.context());

    expect(progress).toMatchObject({ stopped: true, committed: ["T1"], blocked: ["T2"] });
    expect(engine.requests).toHaveLength(1);
    expect((await engine.tasks()).map((entry) => entry.status)).toEqual(["committed", "pending"]);
  });

  it("stops before starting a task when already interrupted", async () => {
    engine = await setUpEngine(plan(task("T1")), { runs: [] });
    engine.controller.abort();

    const progress = await runTasks(engine.context());

    expect(progress.stopped).toBe(true);
    expect(engine.requests).toEqual([]);
  });
});

describe("prepareResume", () => {
  const resume = async () => {
    const migration = await engine.store.migrations.update(engine.migrationId, {});
    return prepareResume({
      store: engine.store,
      migration,
      now: Date.now,
      env: engine.ports.env!,
    });
  };

  it("throws away an attempt that never reported, and the next run starts the task again", async () => {
    engine = await setUpEngine(plan(task("T1")), {
      runs: [
        (request) => {
          fixA(request);
          throw new Error("killed");
        },
        fixA,
      ],
    });
    await expect(runTasks(engine.context())).rejects.toThrow("killed");
    expect(worktreeStatus()).toContain("src/app/a.ts");

    const resumed = await resume();
    const progress = await runTasks(engine.context(), resumed);

    expect(resumed).toEqual({});
    expect(progress.completed).toBe(true);
    expect(engine.requests.map((request) => request.role)).toEqual(["migrate", "migrate"]);
    const attempts = await engine.store.attempts.listByTask((await engine.tasks())[0]!.id);
    expect(attempts.map((attempt) => [attempt.number, attempt.status, attempt.feedback])).toEqual([
      [1, "failed", "interrupted"],
      [2, "passed", null],
    ]);
  });

  it("keeps the work of an agent that had reported and only runs the gates again", async () => {
    engine = await setUpEngine(plan(task("T1")), { runs: [fixA] });
    engine.scanFails.crash = true;
    await expect(runTasks(engine.context())).rejects.toThrow("killed");

    const resumed = await resume();
    expect(resumed.rerun).toMatchObject({ key: "T1", attempt: { number: 1, status: "running" } });
    delete engine.scanFails.crash;
    const progress = await runTasks(engine.context(), resumed);

    expect(progress.completed).toBe(true);
    expect(engine.requests).toHaveLength(1);
    expect(readIn(engine.worktree, "src/app/a.ts")).toBe(FIXED_A);
    const attempts = await engine.store.attempts.listByTask((await engine.tasks())[0]!.id);
    expect(attempts.map((attempt) => [attempt.number, attempt.status])).toEqual([[1, "passed"]]);
  });

  it("gives a paused task another round and leaves committed tasks alone", async () => {
    engine = await setUpEngine(plan(task("T1"), task("T2", { files: ["src/app/b.ts"] })), {
      runs: [fixA, doNothing, doNothing, fixB],
    });
    await runTasks(engine.context());
    expect((await engine.tasks()).map((entry) => entry.status)).toEqual(["committed", "paused"]);

    const resumed = await resume();
    const progress = await runTasks(engine.context(), resumed);

    expect(progress).toMatchObject({ completed: true, committed: ["T1", "T2"] });
    expect(engine.requests).toHaveLength(4);
    const attempts = await engine.store.attempts.listByTask((await engine.tasks())[1]!.id);
    expect(attempts.map((attempt) => attempt.number)).toEqual([1, 2, 3]);
  });
});
