import { newId } from "@arch/schema";
import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/connection.ts";
import * as t from "../db/schema.ts";
import { toRun } from "../mappers.ts";
import { definedFields } from "./defined-fields.ts";
import { must } from "./must.ts";
import type { Repositories } from "./repositories-types.ts";

export const createRunsRepository = (db: Db): Repositories["runs"] => {
  const get: Repositories["runs"]["get"] = async (id) => {
    const row = await db.select().from(t.runs).where(eq(t.runs.id, id)).get();
    return row && toRun(row);
  };
  return {
    get,
    async create(input) {
      const row = {
        id: newId(),
        kind: input.kind,
        provider: input.provider,
        model: input.model ?? null,
        status: "running",
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        summary: null,
        startedAt: Date.now(),
        finishedAt: null,
      };
      await db.insert(t.runs).values(row);
      return toRun(row);
    },
    async update(id, patch) {
      const fields = definedFields(patch);
      if (Object.keys(fields).length > 0) {
        await db.update(t.runs).set(fields).where(eq(t.runs.id, id));
      }
      return must(await get(id), `run ${id}`);
    },
    async list(filter) {
      const query = db.select().from(t.runs);
      const rows = await (filter?.kind ? query.where(eq(t.runs.kind, filter.kind)) : query)
        .orderBy(desc(t.runs.id))
        .all();
      return rows.map(toRun);
    },
  };
};
