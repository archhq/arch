import type { PauseDecision, PauseRequest } from "@arch/migrate";
import { render } from "ink-testing-library";
import { describe, expect, it, vi } from "vitest";
import { createMigrateStore } from "@/features/migrate/model/migrate-state.ts";
import { migrateRows } from "@/features/migrate/lib/migrate-rows.ts";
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
    const view = render(<MigrateView store={store} controls={controls()} />);

    store.dispatch({ type: "task.started", task: "T1", attempt: 1, role: "migrate" });
    store.dispatch({ type: "agent.activity", task: "T1", text: "report_task_done" });
    const running = await until(view.lastFrame, "attempt 1");

    expect(running).toContain("● T1 Split the engine · attempt 1 · migrate · report_task_done");
    expect(running).toContain("○ T2 Move the lobby");

    store.dispatch({ type: "task.committed", task: "T1", sha: "abcdef1234" });
    const done = await until(view.lastFrame, "abcdef1");

    expect(done).toContain("✓ T1 Split the engine abcdef1");
    expect(done).toContain("1/2 tasks");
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

describe("migrate keys and rows", () => {
  it("binds nothing to escape in the run view and ignores unknown keys", () => {
    expect(migrateKeyAction("run", "", { escape: true })).toEqual({ type: "none" });
    expect(migrateKeyAction("run", "z", {})).toEqual({ type: "none" });
    expect(migrateKeyAction("hint", "a", { ctrl: true })).toEqual({ type: "none" });
    expect(migrateKeyAction("hint", "", { backspace: true })).toEqual({ type: "erase" });
    expect(migrateKeyAction("goal", "", { escape: true })).toEqual({ type: "back" });
  });

  it("truncates every row to the width", () => {
    const store = createMigrateStore([{ key: "T1", title: "x".repeat(200), status: "pending" }]);

    const rows = migrateRows(store.getState(), 40);

    expect(rows.every((row) => row.text.length <= 40)).toBe(true);
  });
});
