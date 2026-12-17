import type { PauseDecision, PauseRequest } from "@arch/migrate";
import { render } from "ink-testing-library";
import { describe, expect, it, vi } from "vitest";
import { createMigrateStore } from "@/features/migrate/model/migrate-state.ts";
import { clock, migrateLines } from "@/features/migrate/lib/migrate-rows.ts";
import { migrateKeyAction } from "@/features/migrate/lib/migrate-keymap.ts";
import { MigrateView } from "@/views/migrate/migrate-view.tsx";
import { until } from "./until.ts";

const tasks = [
  { key: "T1", title: "Split the engine", status: "pending" as const },
  { key: "T2", title: "Move the lobby", status: "pending" as const },
];

const controls = () => ({
  onPause: vi.fn<(isPaused: boolean) => void>(),
  onStopAfter: vi.fn<(value: boolean) => void>(),
  onQuit: vi.fn<() => void>(),
  onDecide: vi.fn<(decision: PauseDecision) => void>(),
});

const request = (): PauseRequest =>
  ({
    task: { key: "T1" },
    attempts: [{}, {}, {}],
    feedback: "rules: 1 violation remains\nsrc/a.ts:3",
  }) as unknown as PauseRequest;

describe("MigrateView", () => {
  it("shows the tasks as the run goes, and what the agent is doing", async () => {
    const store = createMigrateStore(tasks);
    const view = render(<MigrateView store={store} controls={controls()} now={() => 0} />);

    store.dispatch({ type: "task.started", task: "T1", attempt: 1, role: "migrate" });
    store.dispatch({ type: "agent.activity", task: "T1", text: "report_task_done" });
    const running = await until(view.lastFrame, "attempt 1");

    expect(running).toMatch(/T1\s+Split the engine\s+attempt 1 · migrate · 0:00/);
    expect(running).toContain("migrate › report_task_done");
    expect(running).toMatch(/○ T2\s+Move the lobby/);

    store.dispatch({ type: "task.committed", task: "T1", sha: "abcdef1234" });
    const done = await until(view.lastFrame, "abcdef1");

    expect(done).toMatch(/✓ T1\s+Split the engine\s+0:00\s+abcdef1/);
    expect(done).toContain("1/2");
    view.unmount();
  });

  it("pauses, stops after the task and quits with the keys of the footer", async () => {
    const store = createMigrateStore(tasks);
    const keys = controls();
    const view = render(<MigrateView store={store} controls={keys} />);
    await until(view.lastFrame, "p pause");

    view.stdin.write("p");
    await until(view.lastFrame, "paused after this step");
    view.stdin.write("P");
    await until(view.lastFrame, "p pause");
    view.stdin.write("s");
    await until(view.lastFrame, "will stop after this task");
    view.stdin.write("q");

    await vi.waitFor(() => expect(keys.onQuit).toHaveBeenCalled());
    expect(keys.onPause.mock.calls).toEqual([[true], [false]]);
    expect(keys.onStopAfter).toHaveBeenCalledWith(true);
    view.unmount();
  });

  it("asks what to do when a task keeps failing, and passes a hint on", async () => {
    const store = createMigrateStore(tasks);
    const keys = controls();
    const view = render(<MigrateView store={store} controls={keys} />);
    await until(view.lastFrame, "p pause");

    store.dispatch({ type: "ui.question", request: request() });
    const asked = await until(view.lastFrame, "r retry");
    expect(asked).toContain("T1 did not pass after 3 attempts");
    expect(asked).toContain("rules: 1 violation remains");

    view.stdin.write("h");
    await until(view.lastFrame, "type a hint");
    view.stdin.write("use the port");
    await until(view.lastFrame, "hint: use the port");
    view.stdin.write("\r");

    await vi.waitFor(() =>
      expect(keys.onDecide).toHaveBeenCalledWith({ kind: "retry", hint: "use the port" }),
    );
    view.unmount();
  });

  it("changes the goal, skips and stops from the question", async () => {
    const store = createMigrateStore(tasks);
    const keys = controls();
    const view = render(<MigrateView store={store} controls={keys} />);
    store.dispatch({ type: "ui.question", request: request() });
    await until(view.lastFrame, "r retry");

    view.stdin.write("c");
    await until(view.lastFrame, "type the new goal");
    view.stdin.write("x");
    await until(view.lastFrame, "goal: x");
    view.stdin.write("\r");
    await vi.waitFor(() =>
      expect(keys.onDecide).toHaveBeenCalledWith({ kind: "change", goal: "x" }),
    );

    view.stdin.write("k");
    await vi.waitFor(() => expect(keys.onDecide).toHaveBeenCalledWith({ kind: "skip" }));
    view.stdin.write("S");
    await vi.waitFor(() => expect(keys.onDecide).toHaveBeenCalledWith({ kind: "stop" }));
    view.unmount();
  });

  it("shows the log and the gate details when asked", async () => {
    const store = createMigrateStore(tasks);
    const view = render(<MigrateView store={store} controls={controls()} />);
    store.dispatch({ type: "ui.log", line: "gate files" });
    store.dispatch({
      type: "gate.result",
      task: "T1",
      attempt: 1,
      result: {
        passed: false,
        checks: [{ name: "rules", ok: false, summary: "1 violation remains" }],
      } as never,
    });
    await until(view.lastFrame, "p pause");

    view.stdin.write("l");
    await until(view.lastFrame, "gate files");
    view.stdin.write("d");
    const gate = await until(view.lastFrame, "gates of T1: failed");

    expect(gate).toContain("✗ rules: 1 violation remains");
    expect(gate).not.toContain("gate files");
    view.unmount();
  });
});

describe("migrate keys and lines", () => {
  it("binds nothing to escape in the run view and ignores unknown keys", () => {
    expect(migrateKeyAction("run", "", { escape: true })).toEqual({ type: "none" });
    expect(migrateKeyAction("run", "z", {})).toEqual({ type: "none" });
    expect(migrateKeyAction("hint", "a", { ctrl: true })).toEqual({ type: "none" });
    expect(migrateKeyAction("hint", "", { backspace: true })).toEqual({ type: "erase" });
    expect(migrateKeyAction("goal", "", { escape: true })).toEqual({ type: "back" });
  });

  it("truncates every line to the width", () => {
    const store = createMigrateStore([{ key: "T1", title: "x".repeat(200), status: "pending" }]);

    const lines = migrateLines(store.getState(), { width: 40, tick: 0, now: 0 });

    expect(lines.every((line) => line.runs.map((run) => run.text).join("").length <= 40)).toBe(
      true,
    );
  });

  it("formats a clock as minutes and seconds", () => {
    expect([clock(0), clock(42_900), clock(231_000)]).toEqual(["0:00", "0:42", "3:51"]);
  });
});

describe("the run as the specification draws it", () => {
  const plan = [
    { key: "T1", title: "Contract TableStore in application", status: "pending" as const },
    { key: "T2", title: "Persistence implements it", status: "pending" as const },
    {
      key: "T3",
      title: "Lobby moves to TableStore",
      status: "pending" as const,
      dependsOn: ["T1", "T2"],
    },
    {
      key: "T4",
      title: "Session without storage imports",
      status: "pending" as const,
      dependsOn: ["T3"],
    },
  ];
  const meta = {
    branch: "arch/migrate-0007",
    migrateRole: "codex",
    fixRole: "claude",
    maxAttempts: 3,
  };

  const at = (store: ReturnType<typeof createMigrateStore>, time: number) =>
    store.dispatch({ type: "ui.clock", at: time });

  it("shows branch and roles, durations, the gates of the running task, what waits, progress and the failed attempt", async () => {
    const store = createMigrateStore(plan, meta);
    at(store, 0);
    store.dispatch({ type: "migration.started", migrationId: "m", tasks: 4 });
    for (const [task, start, end, sha] of [
      ["T1", 0, 42_000, "a1b2c3d4"],
      ["T2", 42_000, 172_000, "e5f6a7b8"],
    ] as const) {
      at(store, start);
      store.dispatch({ type: "task.started", task, attempt: 1, role: "migrate" });
      at(store, end);
      store.dispatch({ type: "task.committed", task, sha });
    }
    at(store, 172_000);
    store.dispatch({ type: "task.started", task: "T3", attempt: 1, role: "migrate" });
    store.dispatch({
      type: "gate.result",
      task: "T3",
      attempt: 1,
      result: {
        passed: false,
        feedback: "",
        checks: [
          {
            id: "rules",
            name: "rules",
            ok: false,
            summary: "no-cycles lobby → persistence → lobby",
            details: [],
          },
        ],
      },
    });
    at(store, 180_000);
    store.dispatch({ type: "task.started", task: "T3", attempt: 2, role: "fix" });
    store.dispatch({ type: "gate.stage", task: "T3", stage: "rules" });
    store.dispatch({
      type: "agent.activity",
      task: "T3",
      text: "src/app/lobby/index.ts: storage → TableStore",
    });
    const view = render(<MigrateView store={store} controls={controls()} now={() => 231_000} />);

    const frame = await until(view.lastFrame, "waits T3");

    expect(`\n${frame}`).toMatchInlineSnapshot(`
      "
       arch migrate  arch/migrate-0007   migrate: codex  fix: claude

       ✓ T1  Contract TableStore in application                                             0:42  a1b2c3d
       ✓ T2  Persistence implements it                                                      2:10  e5f6a7b
       ◐ T3  Lobby moves to TableStore                                          attempt 2/3 · gate · 0:59
         ├ files    ✓
         ├ scan     ✓
         ├ rules    ◐
         └ commands ○
       ○ T4  Session without storage imports                                                     waits T3

       ━━━━━━━━━━━━━━━━━━──────────────────  2/4  3:51
       claude › src/app/lobby/index.ts: storage → TableStore
       attempt 1 failed: rules: no-cycles lobby → persistence → lobby









      p pause · l log · d gate details · s stop after task · q quit"
    `);
    view.unmount();
  });
});
