import { newId } from "@arch/schema";
import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/connection.ts";
import * as t from "../db/schema.ts";
import { stringifyOptional, toProposal } from "../mappers.ts";
import { definedFields } from "./defined-fields.ts";
import { must } from "./must.ts";
import type { Repositories } from "./repositories-types.ts";

export const createProposalsRepository = (db: Db): Repositories["proposals"] => {
  const get: Repositories["proposals"]["get"] = async (id) => {
    const row = await db.select().from(t.proposals).where(eq(t.proposals.id, id)).get();
    return row && toProposal(row);
  };
  return {
    get,
    async create(input) {
      const row = {
        id: newId(),
        runId: input.runId ?? null,
        prompt: input.prompt,
        patch: JSON.stringify(input.patch),
        impact: stringifyOptional(input.impact),
        status: "pending",
        createdAt: Date.now(),
        decidedAt: null,
      };
      await db.insert(t.proposals).values(row);
      return toProposal(row);
    },
    async update(id, patch) {
      const { impact, ...rest } = patch;
      const fields = definedFields({
        ...rest,
        impact: impact === undefined ? undefined : stringifyOptional(impact),
      });
      if (Object.keys(fields).length > 0) {
        await db.update(t.proposals).set(fields).where(eq(t.proposals.id, id));
      }
      return must(await get(id), `proposal ${id}`);
    },
    async latest() {
      const row = await db.select().from(t.proposals).orderBy(desc(t.proposals.id)).limit(1).get();
      return row && toProposal(row);
    },
  };
};
