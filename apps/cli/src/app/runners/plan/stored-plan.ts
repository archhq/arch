import { existsSync } from "node:fs";
import type { Migration, MigrationTask } from "@arch/schema";
import { openStore, projectStatePath } from "@arch/store";

export type StoredPlan = { migration: Migration; tasks: MigrationTask[] };

/** The newest migration that was planned and not started, or none (also when the project has no state yet). */
export const latestPlanned = async (root: string): Promise<StoredPlan | undefined> => {
  if (!existsSync(projectStatePath(root))) return undefined;
  const store = openStore(projectStatePath(root));
  try {
    const migration = await store.migrations.latest();
    if (migration?.status !== "planned") return undefined;
    return { migration, tasks: await store.tasks.listByMigration(migration.id) };
  } finally {
    store.close();
  }
};
