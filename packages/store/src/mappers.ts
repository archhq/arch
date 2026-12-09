import {
  type Migration,
  type MigrationTask,
  type Proposal,
  type Run,
  type TaskAttempt,
  EdgeRef,
  Impact,
  MigrationStatus,
  Name,
  Patch,
  ProposalStatus,
  RepoPath,
  RunKind,
  RunStatus,
  AttemptRole,
  GateResult,
  AttemptStatus,
  TaskId,
  TaskStatus,
} from "@arch/schema";
import { z } from "zod";
import type * as t from "./db/schema.ts";

const parseJson = <S extends z.ZodType>(schema: S, text: string): z.infer<S> =>
  schema.parse(JSON.parse(text));

const parseOptionalJson = <S extends z.ZodType>(
  schema: S,
  text: string | null,
): z.infer<S> | null => (text === null ? null : parseJson(schema, text));

export const stringifyOptional = (value: unknown): string | null =>
  value === null || value === undefined ? null : JSON.stringify(value);

export const toRun = (row: typeof t.runs.$inferSelect): Run => ({
  ...row,
  kind: RunKind.parse(row.kind),
  status: RunStatus.parse(row.status),
});

export const toProposal = (row: typeof t.proposals.$inferSelect): Proposal => ({
  ...row,
  patch: parseJson(Patch, row.patch),
  impact: row.impact === null ? null : parseJson(Impact, row.impact),
  status: ProposalStatus.parse(row.status),
});

export const toMigration = (row: typeof t.migrations.$inferSelect): Migration => ({
  ...row,
  status: MigrationStatus.parse(row.status),
});

export const toTask = (row: typeof t.tasks.$inferSelect): MigrationTask => ({
  ...row,
  key: TaskId.parse(row.key),
  ruleIds: parseJson(z.array(Name), row.ruleIds),
  files: parseJson(z.array(RepoPath), row.files),
  dependsOn: parseJson(z.array(TaskId), row.dependsOn),
  resolves: parseJson(z.array(EdgeRef), row.resolves),
  status: TaskStatus.parse(row.status),
});

export const toAttempt = (row: typeof t.attempts.$inferSelect): TaskAttempt => ({
  ...row,
  role: AttemptRole.parse(row.role),
  status: AttemptStatus.parse(row.status),
  gate: parseOptionalJson(GateResult, row.gate),
});
