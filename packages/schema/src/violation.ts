import { z } from "zod";
import { RepoPath } from "./names.ts";

export const CHECK_KINDS = [
  "layers",
  "forbid",
  "noCycles",
  "maxDeps",
  "onlyThroughContracts",
  "contracts",
  "flows",
  "mapping",
] as const;
export const CheckKind = z.enum(CHECK_KINDS);
export type CheckKind = z.infer<typeof CheckKind>;

export const ViolationSeverity = z.enum(["error", "warning"]);
export type Severity = z.infer<typeof ViolationSeverity>;

export const Evidence = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("edge"),
    file: RepoPath,
    line: z.number().int().min(1),
    to: z.string(),
    text: z.string(),
  }),
  z.object({ kind: z.literal("spec"), path: z.string() }),
  z.object({ kind: z.literal("file"), file: RepoPath }),
]);
export type Evidence = z.infer<typeof Evidence>;

export const Violation = z.object({
  id: z.string().min(1),
  rule: z.string().min(1),
  kind: CheckKind,
  severity: ViolationSeverity,
  message: z.string().min(1),
  why: z.string().min(1),
  evidence: z.array(Evidence).min(1),
});
export type Violation = z.infer<typeof Violation>;
