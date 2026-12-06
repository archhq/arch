import { newId } from "@arch/schema";
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "../db/connection.ts";
import * as t from "../db/schema.ts";
import type { EventScope, Repositories } from "./repositories-types.ts";

const scopeColumns = (scope: EventScope) =>
  "migrationId" in scope
    ? { migrationId: scope.migrationId, runId: null }
    : { migrationId: null, runId: scope.runId };

const scopeFilter = (scope: EventScope) =>
  "migrationId" in scope
    ? eq(t.events.migrationId, scope.migrationId)
    : eq(t.events.runId, scope.runId);

export const createEventsRepository = (db: Db): Repositories["events"] => ({
  async append(scope, type, payload) {
    const id = newId();
    await db.insert(t.events).values({
      id,
      ...scopeColumns(scope),
      type,
      payload: JSON.stringify(payload ?? null),
      createdAt: Date.now(),
    });
    return id;
  },
  async list(scope, type) {
    const where = type ? and(scopeFilter(scope), eq(t.events.type, type)) : scopeFilter(scope);
    const rows = await db.select().from(t.events).where(where).orderBy(asc(t.events.id)).all();
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      payload: JSON.parse(row.payload),
      createdAt: row.createdAt,
    }));
  },
});
