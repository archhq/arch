import { newId } from "@arch/schema";
import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/connection.ts";
import * as t from "../db/schema.ts";
import { toMigration } from "../mappers.ts";
import { definedFields } from "./defined-fields.ts";
import { must } from "./must.ts";
import type { Repositories } from "./repositories-types.ts";

export const createMigrationsRepository = (db: Db): Repositories["migrations"] => {
  const get: Repositories["migrations"]["get"] = async (id) => {
    const row = await db.select().from(t.migrations).where(eq(t.migrations.id, id)).get();
    return row && toMigration(row);
  };
  return {
    get,
    async create(input) {
      const row = {
        id: input.id ?? newId(),
        proposalId: input.proposalId ?? null,
        branch: input.branch,
        worktreePath: input.worktreePath,
        baseSha: input.baseSha,
        status: "planned",
        summary: null,
        startedAt: Date.now(),
        finishedAt: null,
      };
      await db.insert(t.migrations).values(row);
      return toMigration(row);
    },
    async update(id, patch) {
      const fields = definedFields(patch);
      if (Object.keys(fields).length > 0) {
        await db.update(t.migrations).set(fields).where(eq(t.migrations.id, id));
      }
      return must(await get(id), `migration ${id}`);
    },
    async latest() {
      const row = await db
        .select()
        .from(t.migrations)
        .orderBy(desc(t.migrations.id))
        .limit(1)
        .get();
      return row && toMigration(row);
    },
  };
};
