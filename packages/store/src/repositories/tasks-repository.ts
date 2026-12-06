import { newId } from "@arch/schema";
import { asc, eq } from "drizzle-orm";
import type { Db } from "../db/connection.ts";
import * as t from "../db/schema.ts";
import { toTask } from "../mappers.ts";
import { definedFields } from "./defined-fields.ts";
import { must } from "./must.ts";
import type { Repositories } from "./repositories-types.ts";

export const createTasksRepository = (db: Db): Repositories["tasks"] => {
  const get: Repositories["tasks"]["get"] = async (id) => {
    const row = await db.select().from(t.tasks).where(eq(t.tasks.id, id)).get();
    return row && toTask(row);
  };
  return {
    get,
    async createMany(migrationId, plan) {
      const rows = plan.map((task, position) => ({
        id: newId(),
        migrationId,
        key: task.id,
        position,
        title: task.title,
        goal: task.goal,
        ruleIds: JSON.stringify(task.ruleIds),
        files: JSON.stringify(task.files),
        dependsOn: JSON.stringify(task.dependsOn),
        resolves: JSON.stringify(task.resolves),
        status: "pending",
        commitSha: null,
        startedAt: null,
        finishedAt: null,
      }));
      if (rows.length > 0) await db.insert(t.tasks).values(rows);
      return rows.map(toTask);
    },
    async update(id, patch) {
      const fields = definedFields(patch);
      if (Object.keys(fields).length > 0) {
        await db.update(t.tasks).set(fields).where(eq(t.tasks.id, id));
      }
      return must(await get(id), `task ${id}`);
    },
    async listByMigration(migrationId) {
      const rows = await db
        .select()
        .from(t.tasks)
        .where(eq(t.tasks.migrationId, migrationId))
        .orderBy(asc(t.tasks.position))
        .all();
      return rows.map(toTask);
    },
  };
};
