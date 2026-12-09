import type { MigrationTask, TaskAttempt, TokenUsage } from "@arch/schema";
import { type TaskOutcome, executeTask } from "./execute-task.ts";
import type { RunContext } from "./run-context.ts";

export type RunProgress = {
  /** Every task is committed: what is left is the final check. */
  completed: boolean;
  committed: string[];
  skipped: string[];
  /** Tasks that never ran because a task they depend on was skipped or stopped. */
  blocked: string[];
  stopped: boolean;
  usage: TokenUsage;
};

export type RunOptions = { rerun?: { key: string; attempt: TaskAttempt } };

const isDone = (task: MigrationTask): boolean =>
  task.status === "committed" || task.status === "skipped";

/** Runs the tasks in their order. Stops at the first task the person stops, and leaves the rest pending. */
export const runTasks = async (ctx: RunContext, options: RunOptions = {}): Promise<RunProgress> => {
  const tasks = await ctx.store.tasks.listByMigration(ctx.migration.id);
  await ctx.store.migrations.update(ctx.migration.id, { status: "running" });
  await ctx.emit({ type: "migration.started", migrationId: ctx.migration.id, tasks: tasks.length });
  const state = new Map(tasks.map((task) => [task.key, task]));
  const blocked: string[] = [];
  let stopped = false;
  for (const [index, listed] of tasks.entries()) {
    const task = state.get(listed.key)!;
    if (isDone(task)) continue;
    await ctx.ports.waitIfPaused?.();
    if (ctx.ports.shouldStop?.()) {
      stopped = true;
      break;
    }
    const waitsFor = task.dependsOn.some((key) => state.get(key)?.status !== "committed");
    if (waitsFor) {
      blocked.push(task.key);
      continue;
    }
    const outcome: TaskOutcome = await executeTask(
      ctx,
      task,
      { index, total: tasks.length },
      options.rerun?.key === task.key ? { rerun: options.rerun.attempt } : {},
    );
    state.set(task.key, {
      ...task,
      status: outcome === "committed" ? "committed" : outcome === "skipped" ? "skipped" : "paused",
    });
    if (outcome === "stopped") {
      stopped = true;
      break;
    }
  }
  const all = [...state.values()];
  const pendingKeys = all.filter((task) => !isDone(task)).map((task) => task.key);
  return {
    completed:
      !stopped && pendingKeys.length === 0 && all.every((task) => task.status === "committed"),
    committed: all.filter((task) => task.status === "committed").map((task) => task.key),
    skipped: all.filter((task) => task.status === "skipped").map((task) => task.key),
    blocked: stopped ? pendingKeys.filter((key) => state.get(key)?.status === "pending") : blocked,
    stopped,
    usage: ctx.usage(),
  };
};
