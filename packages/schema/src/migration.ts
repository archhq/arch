import { z } from "zod";
import { Name, RepoPath } from "./names.ts";
import { EdgeRef } from "./plan.ts";

const opBase = {
  /** Index of the patch op this operation comes from; null when the spec was edited by hand. */
  patchOp: z.number().int().min(0).nullable(),
  /** Keys of the violations this operation removes (see violationKey in @arch/rules). */
  resolves: z.array(z.string()),
};

export const CreateModuleMigrationOp = z.strictObject({
  kind: z.literal("createModule"),
  ...opBase,
  module: Name,
  layer: Name,
  path: RepoPath,
});

export const MoveFilesMigrationOp = z.strictObject({
  kind: z.literal("moveFiles"),
  ...opBase,
  from: Name.nullable(),
  to: Name.nullable(),
  files: z.array(RepoPath).min(1),
});

export const AddContractMigrationOp = z.strictObject({
  kind: z.literal("addContract"),
  ...opBase,
  contract: Name,
  owner: Name.nullable(),
});

export const RewireMigrationOp = z.strictObject({
  kind: z.literal("rewire"),
  ...opBase,
  module: Name,
  edges: z.array(EdgeRef),
  reason: z.string(),
});

export const RemoveModuleMigrationOp = z.strictObject({
  kind: z.literal("removeModule"),
  ...opBase,
  module: Name,
});

export const MigrationOp = z.discriminatedUnion("kind", [
  CreateModuleMigrationOp,
  MoveFilesMigrationOp,
  AddContractMigrationOp,
  RewireMigrationOp,
  RemoveModuleMigrationOp,
]);
export type MigrationOp = z.infer<typeof MigrationOp>;

export const MAX_REPORT_LENGTH = 4000;

/** What the migrate and fix roles hand over with report_task_done. */
export const TaskReport = z.strictObject({
  summary: z.string().min(1).max(MAX_REPORT_LENGTH),
});
export type TaskReport = z.infer<typeof TaskReport>;
