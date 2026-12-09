import type {
  Impact,
  AttemptRole,
  Migration,
  MigrationTask,
  Patch,
  PlanTask,
  Proposal,
  Run,
  RunKind,
  TaskAttempt,
} from "@arch/schema";

export type NewRun = { kind: RunKind; provider: string; model?: string | null };
export type RunPatch = Partial<
  Pick<
    Run,
    | "status"
    | "model"
    | "summary"
    | "finishedAt"
    | "inputTokens"
    | "cachedInputTokens"
    | "outputTokens"
  >
>;

export type NewProposal = {
  prompt: string;
  patch: Patch;
  impact?: Impact | null;
  runId?: string | null;
};
export type ProposalPatch = Partial<Pick<Proposal, "status" | "impact" | "decidedAt">>;

export type NewMigration = {
  id?: string;
  proposalId?: string | null;
  branch: string;
  worktreePath: string;
  baseSha: string;
};
export type MigrationPatch = Partial<
  Pick<Migration, "status" | "summary" | "finishedAt" | "worktreePath">
>;

export type TaskPatch = Partial<
  Pick<MigrationTask, "status" | "goal" | "commitSha" | "startedAt" | "finishedAt">
>;

export type NewAttempt = {
  taskId: string;
  number: number;
  role: AttemptRole;
  runId?: string | null;
};
export type AttemptPatch = Partial<
  Pick<TaskAttempt, "status" | "feedback" | "gate" | "agentSessionId" | "finishedAt">
>;

export type EventScope = { migrationId: string } | { runId: string };
export type StoredEvent = { id: string; type: string; payload: unknown; createdAt: number };

export type Repositories = {
  runs: {
    create(input: NewRun): Promise<Run>;
    get(id: string): Promise<Run | undefined>;
    update(id: string, patch: RunPatch): Promise<Run>;
    list(filter?: { kind?: RunKind }): Promise<Run[]>;
  };
  proposals: {
    create(input: NewProposal): Promise<Proposal>;
    get(id: string): Promise<Proposal | undefined>;
    update(id: string, patch: ProposalPatch): Promise<Proposal>;
    latest(): Promise<Proposal | undefined>;
  };
  migrations: {
    create(input: NewMigration): Promise<Migration>;
    get(id: string): Promise<Migration | undefined>;
    update(id: string, patch: MigrationPatch): Promise<Migration>;
    latest(): Promise<Migration | undefined>;
  };
  tasks: {
    createMany(migrationId: string, plan: readonly PlanTask[]): Promise<MigrationTask[]>;
    get(id: string): Promise<MigrationTask | undefined>;
    update(id: string, patch: TaskPatch): Promise<MigrationTask>;
    listByMigration(migrationId: string): Promise<MigrationTask[]>;
  };
  attempts: {
    create(input: NewAttempt): Promise<TaskAttempt>;
    update(id: string, patch: AttemptPatch): Promise<TaskAttempt>;
    listByTask(taskId: string): Promise<TaskAttempt[]>;
  };
  events: {
    append(scope: EventScope, type: string, payload: unknown): Promise<string>;
    list(scope: EventScope, type?: string): Promise<StoredEvent[]>;
  };
  kv: {
    get(key: string): Promise<string | undefined>;
    set(key: string, value: string): Promise<void>;
  };
};
