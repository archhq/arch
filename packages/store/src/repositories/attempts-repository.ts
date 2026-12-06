import { newId } from "@arch/schema";
import { asc, eq } from "drizzle-orm";
import type { Db } from "../db/connection.ts";
import * as t from "../db/schema.ts";
import { stringifyOptional, toAttempt } from "../mappers.ts";
import { definedFields } from "./defined-fields.ts";
import { must } from "./must.ts";
import type { Repositories } from "./repositories-types.ts";

export const createAttemptsRepository = (db: Db): Repositories["attempts"] => {
  const get = async (id: string) => {
    const row = await db.select().from(t.attempts).where(eq(t.attempts.id, id)).get();
    return row && toAttempt(row);
  };
  return {
    async create(input) {
      const row = {
        id: newId(),
        taskId: input.taskId,
        runId: input.runId ?? null,
        number: input.number,
        role: input.role,
        status: "running",
        feedback: null,
        gate: null,
        agentSessionId: null,
        startedAt: Date.now(),
        finishedAt: null,
      };
      await db.insert(t.attempts).values(row);
      return toAttempt(row);
    },
    async update(id, patch) {
      const { gate, ...rest } = patch;
      const fields = definedFields({
        ...rest,
        gate: gate === undefined ? undefined : stringifyOptional(gate),
      });
      if (Object.keys(fields).length > 0) {
        await db.update(t.attempts).set(fields).where(eq(t.attempts.id, id));
      }
      return must(await get(id), `attempt ${id}`);
    },
    async listByTask(taskId) {
      const rows = await db
        .select()
        .from(t.attempts)
        .where(eq(t.attempts.taskId, taskId))
        .orderBy(asc(t.attempts.number))
        .all();
      return rows.map(toAttempt);
    },
  };
};
