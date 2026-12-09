import { z } from "zod";
import { Name } from "./names.ts";
import { Roles } from "./provider.ts";
import { addDuplicateIssues } from "./unique.ts";

export const MAX_SCAN_CONCURRENCY = 16;
export const MAX_ATTEMPTS = 10;
export const MAX_VALIDATE_SECONDS = 3600;
export const DEFAULT_BRANCH_PREFIX = "arch/migrate-";

const isSafeBranchPrefix = (prefix: string): boolean =>
  !prefix.includes("..") && !prefix.includes("//") && !prefix.endsWith(".lock");

export const ScanConfig = z.strictObject({
  include: z.array(z.string().min(1)).default(["**"]),
  exclude: z.array(z.string().min(1)).default([]),
  concurrency: z.number().int().min(1).max(MAX_SCAN_CONCURRENCY).default(4),
});
export type ScanConfig = z.infer<typeof ScanConfig>;

export const ValidateCommand = z.strictObject({
  id: Name,
  run: z.string().min(1),
  timeoutSec: z.number().int().min(1).max(MAX_VALIDATE_SECONDS).default(600),
});
export type ValidateCommand = z.infer<typeof ValidateCommand>;

export const MigrateConfig = z.strictObject({
  setup: z.array(z.string().min(1)).default([]),
  maxAttempts: z.number().int().min(1).max(MAX_ATTEMPTS).default(3),
  branchPrefix: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, "start with a letter or digit")
    .refine(isSafeBranchPrefix, "use a prefix git accepts in a branch name")
    .default(DEFAULT_BRANCH_PREFIX),
});
export type MigrateConfig = z.infer<typeof MigrateConfig>;

export const ArchConfig = z
  .strictObject({
    roles: Roles.default({}),
    scan: ScanConfig.prefault({}),
    validate: z.array(ValidateCommand).default([]),
    migrate: MigrateConfig.prefault({}),
    unmapped: z.enum(["warn", "error"]).default("warn"),
  })
  .superRefine((config, ctx) => {
    addDuplicateIssues(
      ctx,
      config.validate.map((command) => command.id),
      ["validate"],
      "validate id",
      ["id"],
    );
  });
export type ArchConfig = z.infer<typeof ArchConfig>;
export type ArchConfigInput = z.input<typeof ArchConfig>;
