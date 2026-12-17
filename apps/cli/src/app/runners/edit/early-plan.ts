import type { ArchConfig, Migration, Patch, Spec } from "@arch/schema";
import { type ProjectPaths } from "@arch/spec";
import { openStore, projectStatePath } from "@arch/store";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError } from "@/shared/lib/errors.ts";
import { planMigration } from "@/app/runners/plan/run-plan.ts";
import { latestPlanned } from "@/app/runners/plan/stored-plan.ts";

export type PlanTaskLine = { key: string; title: string; dependsOn: string[] };

export type EarlyPlan = {
  migration?: Migration;
  tasks: PlanTaskLine[];
  /** Why there is no plan to show: the proposal is still shown, and approving plans it then. */
  note?: string;
};

/**
 * Plans the work for a proposed change before anyone approves it, so the screen can show the graph after the
 * change together with the tasks that get the code there. What already breaks a rule is planned with the change.
 */
export const planEarly = async (
  ctx: CliContext,
  paths: ProjectPaths,
  config: ArchConfig,
  change: { before: Spec; after: Spec; patch: Patch; proposalId: string },
): Promise<EarlyPlan> => {
  try {
    const planned = await planMigration({ ...ctx, out: () => {} }, paths, config, change, {
      fix: true,
    });
    if (!planned.migration) return { tasks: [] };
    const stored = await latestPlanned(paths.root);
    return {
      migration: planned.migration,
      tasks: (stored?.tasks ?? []).map((task) => ({
        key: task.key,
        title: task.title,
        dependsOn: task.dependsOn,
      })),
    };
  } catch (error) {
    if (error instanceof CliError) return { tasks: [], note: error.message };
    throw error;
  }
};

/** A plan nobody approved is not left for arch migrate to pick up. */
export const dropPlan = async (root: string, migration: Migration, now: number): Promise<void> => {
  const store = openStore(projectStatePath(root));
  try {
    await store.migrations.update(migration.id, { status: "aborted", finishedAt: now });
  } finally {
    store.close();
  }
};
