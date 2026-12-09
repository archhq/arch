import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { kv } from "../src/db/schema.ts";
import { type SqliteStore, openStore } from "../src/index.ts";
import { planTask, sampleImpact, samplePatch } from "./factories.ts";

let store: SqliteStore;

const causedBy = (pattern: RegExp) => ({ cause: { message: expect.stringMatching(pattern) } });

beforeEach(() => {
  store = openStore();
});
afterEach(() => store.close());

describe("runs", () => {
  it("starts a run as running with zero tokens", async () => {
    const run = await store.runs.create({ kind: "scan", provider: "claude", model: "haiku" });

    expect(run).toMatchObject({
      kind: "scan",
      provider: "claude",
      model: "haiku",
      status: "running",
      inputTokens: 0,
      finishedAt: null,
    });
    expect(await store.runs.get(run.id)).toEqual(run);
  });

  it("records the result of a run", async () => {
    const run = await store.runs.create({ kind: "edit", provider: "claude" });

    const done = await store.runs.update(run.id, {
      status: "done",
      inputTokens: 1200,
      outputTokens: 300,
      finishedAt: run.startedAt + 5,
    });

    expect(done).toMatchObject({
      status: "done",
      inputTokens: 1200,
      outputTokens: 300,
      model: null,
    });
  });

  it("changes nothing for an empty patch", async () => {
    const run = await store.runs.create({ kind: "scan", provider: "claude" });

    expect(await store.runs.update(run.id, {})).toEqual(run);
  });

  it("lists newest first and can filter by kind", async () => {
    const scan = await store.runs.create({ kind: "scan", provider: "a" });
    const edit = await store.runs.create({ kind: "edit", provider: "a" });

    expect((await store.runs.list()).map((run) => run.id)).toEqual([edit.id, scan.id]);
    expect((await store.runs.list({ kind: "scan" })).map((run) => run.id)).toEqual([scan.id]);
  });

  it("names the run that is missing", async () => {
    await expect(store.runs.update("nope", { status: "done" })).rejects.toThrow(
      "arch: run nope not found",
    );
    expect(await store.runs.get("nope")).toBeUndefined();
  });
});

describe("proposals", () => {
  it("stores the patch and parses it back", async () => {
    const proposal = await store.proposals.create({ prompt: "split storage", patch: samplePatch });

    expect(proposal).toMatchObject({ status: "pending", impact: null, decidedAt: null });
    expect((await store.proposals.get(proposal.id))?.patch).toEqual(samplePatch);
  });

  it("keeps the impact and the decision", async () => {
    const proposal = await store.proposals.create({ prompt: "p", patch: samplePatch });

    const approved = await store.proposals.update(proposal.id, {
      status: "approved",
      impact: sampleImpact,
      decidedAt: 99,
    });

    expect(approved).toMatchObject({
      status: "approved",
      impact: sampleImpact,
      decidedAt: 99,
    });
  });

  it("returns the latest proposal", async () => {
    expect(await store.proposals.latest()).toBeUndefined();
    await store.proposals.create({ prompt: "first", patch: samplePatch });
    const second = await store.proposals.create({ prompt: "second", patch: samplePatch });

    expect((await store.proposals.latest())?.id).toBe(second.id);
  });

  it("links a proposal to the run that made it and keeps it when the run goes", async () => {
    const run = await store.runs.create({ kind: "edit", provider: "claude" });
    const proposal = await store.proposals.create({
      prompt: "p",
      patch: samplePatch,
      runId: run.id,
    });
    store.connection.raw.prepare("DELETE FROM runs WHERE id = ?").run(run.id);

    expect((await store.proposals.get(proposal.id))?.runId).toBeNull();
  });
});

describe("migrations and tasks", () => {
  const newMigration = () =>
    store.migrations.create({ branch: "arch/migrate-1", worktreePath: "/w", baseSha: "abc" });

  it("starts a migration as planned", async () => {
    const migration = await newMigration();

    expect(migration).toMatchObject({ status: "planned", proposalId: null, summary: null });
    expect((await store.migrations.update(migration.id, { status: "running" })).status).toBe(
      "running",
    );
    expect((await store.migrations.latest())?.id).toBe(migration.id);
  });

  it("returns nothing when there is no migration yet", async () => {
    expect(await store.migrations.latest()).toBeUndefined();
    await expect(store.migrations.update("nope", { status: "done" })).rejects.toThrow(
      "migration nope not found",
    );
  });

  it("creates the tasks of a plan in order with their lists intact", async () => {
    const migration = await newMigration();

    const created = await store.tasks.createMany(migration.id, [
      planTask("T1"),
      planTask("T2", { dependsOn: ["T1"], ruleIds: [] }),
    ]);

    expect(created.map((task) => [task.key, task.position, task.status])).toEqual([
      ["T1", 0, "pending"],
      ["T2", 1, "pending"],
    ]);
    const listed = await store.tasks.listByMigration(migration.id);
    expect(listed[0]).toMatchObject({
      ruleIds: ["via-contracts"],
      files: ["src/app/lobby/**"],
      resolves: [{ from: "src/app/lobby/index.ts", line: 4 }],
    });
    expect(listed[1]?.dependsOn).toEqual(["T1"]);
  });

  it("accepts an empty plan", async () => {
    const migration = await newMigration();

    expect(await store.tasks.createMany(migration.id, [])).toEqual([]);
  });

  it("rejects a task key used twice in one migration", async () => {
    const migration = await newMigration();

    await expect(
      store.tasks.createMany(migration.id, [planTask("T1"), planTask("T1")]),
    ).rejects.toMatchObject(causedBy(/UNIQUE/));
    expect(await store.tasks.listByMigration(migration.id)).toEqual([]);
  });

  it("moves a task through its states and keeps the commit", async () => {
    const migration = await newMigration();
    const [task] = await store.tasks.createMany(migration.id, [planTask("T1")]);

    const committed = await store.tasks.update(task!.id, {
      status: "committed",
      commitSha: "deadbeef",
      startedAt: 1,
      finishedAt: 2,
    });

    expect(committed).toMatchObject({ status: "committed", commitSha: "deadbeef", finishedAt: 2 });
    expect((await store.tasks.get(task!.id))?.status).toBe("committed");
    await expect(store.tasks.update("nope", {})).rejects.toThrow("task nope not found");
  });

  it("removes tasks, attempts and events with their migration", async () => {
    const migration = await newMigration();
    const [task] = await store.tasks.createMany(migration.id, [planTask("T1")]);
    await store.attempts.create({ taskId: task!.id, number: 1, role: "migrate" });
    await store.events.append({ migrationId: migration.id }, "task-started", { key: "T1" });

    store.connection.raw.prepare("DELETE FROM migrations WHERE id = ?").run(migration.id);

    expect(await store.tasks.get(task!.id)).toBeUndefined();
    expect(await store.attempts.listByTask(task!.id)).toEqual([]);
    expect(await store.events.list({ migrationId: migration.id })).toEqual([]);
  });
});

describe("attempts", () => {
  const newTask = async () => {
    const migration = await store.migrations.create({
      branch: "b",
      worktreePath: "/w",
      baseSha: "abc",
    });
    const [task] = await store.tasks.createMany(migration.id, [planTask("T1")]);
    return task!;
  };

  it("records an attempt with the gate report", async () => {
    const gate = {
      passed: false,
      checks: [
        { id: "rules" as const, name: "rules", ok: false, summary: "1 violation", details: [] },
      ],
      feedback: "no-cycles: lobby → persistence → lobby",
    };
    const task = await newTask();
    const attempt = await store.attempts.create({ taskId: task.id, number: 1, role: "migrate" });

    const failed = await store.attempts.update(attempt.id, {
      status: "failed",
      feedback: "no-cycles: lobby → persistence → lobby",
      gate,
      agentSessionId: "session-1",
      finishedAt: 9,
    });

    expect(attempt).toMatchObject({ status: "running", gate: null, feedback: null });
    expect(failed).toMatchObject({
      status: "failed",
      gate,
      agentSessionId: "session-1",
    });
  });

  it("lists attempts in order and rejects a number used twice", async () => {
    const task = await newTask();
    await store.attempts.create({ taskId: task.id, number: 2, role: "fix" });
    await store.attempts.create({ taskId: task.id, number: 1, role: "migrate" });

    expect((await store.attempts.listByTask(task.id)).map((attempt) => attempt.number)).toEqual([
      1, 2,
    ]);
    await expect(
      store.attempts.create({ taskId: task.id, number: 1, role: "fix" }),
    ).rejects.toMatchObject(causedBy(/UNIQUE/));
  });

  it("rejects an attempt for a task that does not exist", async () => {
    await expect(
      store.attempts.create({ taskId: "nope", number: 1, role: "migrate" }),
    ).rejects.toMatchObject(causedBy(/FOREIGN KEY/));
    await expect(store.attempts.update("nope", { status: "passed" })).rejects.toThrow(
      "attempt nope not found",
    );
  });

  it("keeps the attempt when its run is removed", async () => {
    const task = await newTask();
    const run = await store.runs.create({ kind: "migrate", provider: "codex" });
    const attempt = await store.attempts.create({
      taskId: task.id,
      number: 1,
      role: "migrate",
      runId: run.id,
    });
    store.connection.raw.prepare("DELETE FROM runs WHERE id = ?").run(run.id);

    expect((await store.attempts.listByTask(task.id))[0]).toMatchObject({
      id: attempt.id,
      runId: null,
    });
  });
});

describe("events", () => {
  it("lists the events of a run in the order they were added", async () => {
    const run = await store.runs.create({ kind: "scan", provider: "claude" });
    await store.events.append({ runId: run.id }, "progress", { text: "a.ts" });
    await store.events.append({ runId: run.id }, "usage", { inputTokens: 5 });
    await store.events.append({ runId: run.id }, "progress", { text: "b.ts" });

    const all = await store.events.list({ runId: run.id });
    const progress = await store.events.list({ runId: run.id }, "progress");

    expect(all.map((event) => event.type)).toEqual(["progress", "usage", "progress"]);
    expect(progress.map((event) => event.payload)).toEqual([{ text: "a.ts" }, { text: "b.ts" }]);
  });

  it("keeps the events of a migration apart from those of a run", async () => {
    const run = await store.runs.create({ kind: "scan", provider: "claude" });
    const migration = await store.migrations.create({
      branch: "b",
      worktreePath: "/w",
      baseSha: "abc",
    });
    await store.events.append({ runId: run.id }, "progress", null);
    await store.events.append({ migrationId: migration.id }, "task-started", undefined);

    expect(await store.events.list({ runId: run.id })).toHaveLength(1);
    expect((await store.events.list({ migrationId: migration.id }))[0]).toMatchObject({
      type: "task-started",
      payload: null,
    });
  });

  it("refuses an event that belongs to nothing", () => {
    expect(() =>
      store.connection.raw
        .prepare("INSERT INTO events (id, type, payload, created_at) VALUES ('e', 't', 'null', 1)")
        .run(),
    ).toThrow(/events_scope_check/);
  });
});

describe("transactions", () => {
  it("rolls back a whole batch when one statement fails", async () => {
    const row = (value: string) => ({ key: "same", value, createdAt: 1 });

    const write = store.db.batch([
      store.db.insert(kv).values(row("first")),
      store.db.insert(kv).values(row("second")),
    ]);

    await expect(write).rejects.toThrow(/UNIQUE/);
    expect(await store.kv.get("same")).toBeUndefined();
  });

  it("commits a batch that succeeds", async () => {
    await store.db.batch([
      store.db.insert(kv).values({ key: "a", value: "1", createdAt: 1 }),
      store.db.insert(kv).values({ key: "b", value: "2", createdAt: 1 }),
    ]);

    expect([await store.kv.get("a"), await store.kv.get("b")]).toEqual(["1", "2"]);
  });
});

describe("kv", () => {
  it("returns nothing for an unknown key and overwrites a known one", async () => {
    expect(await store.kv.get("last-scan")).toBeUndefined();

    await store.kv.set("last-scan", "1");
    await store.kv.set("last-scan", "2");

    expect(await store.kv.get("last-scan")).toBe("2");
  });
});
