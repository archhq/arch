import { z } from "zod";
import { GateResult } from "./gate.ts";
import { Impact } from "./impact.ts";
import { Name, RepoPath } from "./names.ts";
import { Patch } from "./patch.ts";
import { EdgeRef, TaskId } from "./plan.ts";
import { ProviderName } from "./provider.ts";

const Count = z.number().int().min(0);
const Timestamp = z.number().int().min(0);

export const RunKind = z.enum(["init", "scan", "edit", "plan", "migrate", "fix"]);
export type RunKind = z.infer<typeof RunKind>;

export const RunStatus = z.enum(["running", "done", "failed", "cancelled"]);
export type RunStatus = z.infer<typeof RunStatus>;

export const Run = z.object({
  id: z.string(),
  kind: RunKind,
  provider: ProviderName,
  model: z.string().nullable(),
  status: RunStatus,
  inputTokens: Count,
  cachedInputTokens: Count,
  outputTokens: Count,
  summary: z.string().nullable(),
  startedAt: Timestamp,
  finishedAt: Timestamp.nullable(),
});
export type Run = z.infer<typeof Run>;

export const ProposalStatus = z.enum(["pending", "approved", "rejected", "superseded"]);
export type ProposalStatus = z.infer<typeof ProposalStatus>;

export const Proposal = z.object({
  id: z.string(),
  runId: z.string().nullable(),
  prompt: z.string(),
  patch: Patch,
  impact: Impact.nullable(),
  status: ProposalStatus,
  createdAt: Timestamp,
  decidedAt: Timestamp.nullable(),
});
export type Proposal = z.infer<typeof Proposal>;

export const MigrationStatus = z.enum([
  "planned",
  "running",
  "paused",
  "done",
  "failed",
  "aborted",
]);
export type MigrationStatus = z.infer<typeof MigrationStatus>;

export const Migration = z.object({
  id: z.string(),
  proposalId: z.string().nullable(),
  branch: z.string(),
  worktreePath: z.string(),
  baseSha: z.string(),
  status: MigrationStatus,
  summary: z.string().nullable(),
  startedAt: Timestamp,
  finishedAt: Timestamp.nullable(),
});
export type Migration = z.infer<typeof Migration>;

export const TaskStatus = z.enum([
  "pending",
  "running",
  "gate",
  "committed",
  "failed",
  "paused",
  "skipped",
]);
export type TaskStatus = z.infer<typeof TaskStatus>;

export const MigrationTask = z.object({
  id: z.string(),
  migrationId: z.string(),
  key: TaskId,
  position: Count,
  title: z.string(),
  goal: z.string(),
  ruleIds: z.array(Name),
  files: z.array(RepoPath),
  dependsOn: z.array(TaskId),
  resolves: z.array(EdgeRef),
  status: TaskStatus,
  commitSha: z.string().nullable(),
  startedAt: Timestamp.nullable(),
  finishedAt: Timestamp.nullable(),
});
export type MigrationTask = z.infer<typeof MigrationTask>;

export const AttemptRole = z.enum(["migrate", "fix"]);
export type AttemptRole = z.infer<typeof AttemptRole>;

export const AttemptStatus = z.enum(["running", "passed", "failed"]);
export type AttemptStatus = z.infer<typeof AttemptStatus>;

export const TaskAttempt = z.object({
  id: z.string(),
  taskId: z.string(),
  runId: z.string().nullable(),
  number: z.number().int().min(1),
  role: AttemptRole,
  status: AttemptStatus,
  feedback: z.string().nullable(),
  gate: GateResult.nullable(),
  agentSessionId: z.string().nullable(),
  startedAt: Timestamp,
  finishedAt: Timestamp.nullable(),
});
export type TaskAttempt = z.infer<typeof TaskAttempt>;
