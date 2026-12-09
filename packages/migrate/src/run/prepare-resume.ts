import type { Migration, TaskAttempt } from "@arch/schema";
import { discardChanges } from "./changed-files.ts";
import type { MigrationStore } from "./types.ts";

export type ResumePlan = { rerun?: { key: string; attempt: TaskAttempt } };

type Reported = { task: string; attempt: number };

const isReported = (payload: unknown): payload is Reported =>
  typeof payload === "object" &&
  payload !== null &&
  typeof (payload as Reported).task === "string" &&
  typeof (payload as Reported).attempt === "number";

/**
 * Gets a migration that was stopped, paused or killed ready to go on. Everything after the last commit is
 * thrown away, except the work of an agent that had already reported: its gates run again instead of its
 * whole task. Tasks that failed or paused get another round of attempts.
 */
export const prepareResume = async (input: {
  store: MigrationStore;
  migration: Migration;
  now: () => number;
  env?: NodeJS.ProcessEnv;
}): Promise<ResumePlan> => {
  const { store, migration } = input;
  const tasks = await store.tasks.listByMigration(migration.id);
  const reported = (await store.events.list({ migrationId: migration.id }, "task.reported"))
    .map((event) => event.payload)
    .filter(isReported);
  let rerun: ResumePlan["rerun"];
  for (const task of tasks) {
    if (task.status === "committed" || task.status === "skipped") continue;
    const running = (await store.attempts.listByTask(task.id))
      .filter((attempt) => attempt.status === "running")
      .at(-1);
    const hasReported =
      running !== undefined &&
      reported.some((entry) => entry.task === task.key && entry.attempt === running.number);
    if (running && hasReported && !rerun) {
      rerun = { key: task.key, attempt: running };
      continue;
    }
    if (running) {
      await store.attempts.update(running.id, {
        status: "failed",
        feedback: "interrupted",
        finishedAt: input.now(),
      });
    }
    if (task.status !== "pending") await store.tasks.update(task.id, { status: "pending" });
  }
  if (!rerun) discardChanges(migration.worktreePath, input.env);
  return rerun ? { rerun } : {};
};
