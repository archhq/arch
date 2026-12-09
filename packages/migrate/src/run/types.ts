import type {
  AttemptRole,
  Facts,
  GateResult,
  Migration,
  MigrationStatus,
  MigrationTask,
  TaskAttempt,
  TaskReport,
  TokenUsage,
} from "@arch/schema";
import type { RunCommand } from "../exec/run-command.ts";
import type { GateStage } from "../gate/run-gates.ts";

export type MigrationEvent =
  | { type: "migration.started"; migrationId: string; tasks: number }
  | { type: "task.started"; task: string; attempt: number; role: AttemptRole }
  | { type: "agent.activity"; task: string; text: string }
  | { type: "task.reported"; task: string; attempt: number; summary: string }
  | { type: "gate.stage"; task: string; stage: GateStage }
  | { type: "gate.result"; task: string; attempt: number; result: GateResult }
  | { type: "task.committed"; task: string; sha: string }
  | { type: "task.paused"; task: string }
  | { type: "task.skipped"; task: string }
  | { type: "migration.finished"; status: MigrationStatus; summary: string };

export type TaskRunRequest = {
  role: AttemptRole;
  task: MigrationTask;
  systemPrompt: string;
  prompt: string;
  cwd: string;
  signal: AbortSignal;
  onActivity(text: string): void;
};

/** What an agent run came back with. The agent reports through report_task_done; without one the task is not done. */
export type TaskRunResult = {
  ok: boolean;
  report?: TaskReport;
  error?: string;
  usage: TokenUsage;
  sessionId?: string;
};

export type ScanOutcome = { ok: true; facts: Facts } | { ok: false; error: string };

export type PauseRequest = {
  task: MigrationTask;
  attempts: TaskAttempt[];
  feedback: string;
};

/** What the person decided when a task failed all its attempts. */
export type PauseDecision =
  | { kind: "retry"; hint?: string }
  | { kind: "change"; goal: string }
  | { kind: "skip" }
  | { kind: "stop" };

export type MigrationPorts = {
  runTask(request: TaskRunRequest): Promise<TaskRunResult>;
  /** Scans what changed in the worktree, starting from the facts of the last commit. */
  scan(previous: Facts, signal: AbortSignal): Promise<ScanOutcome>;
  runCommand: RunCommand;
  decide(request: PauseRequest): Promise<PauseDecision>;
  onEvent?(event: MigrationEvent): void;
  /** Resolves when the run may go on: the person asked to pause after the current step, and has not resumed yet. */
  waitIfPaused?(): Promise<void>;
  /** True once the person asked to stop after the current task. */
  shouldStop?(): boolean;
  env?: NodeJS.ProcessEnv;
};

type Patch<T, K extends keyof T> = Partial<Pick<T, K>>;

/** The persistence the run needs; @arch/store satisfies it, tests use the same store in memory. */
export type MigrationStore = {
  migrations: {
    update(
      id: string,
      patch: Patch<Migration, "status" | "summary" | "finishedAt" | "worktreePath">,
    ): Promise<Migration>;
  };
  tasks: {
    update(
      id: string,
      patch: Patch<MigrationTask, "status" | "goal" | "commitSha" | "startedAt" | "finishedAt">,
    ): Promise<MigrationTask>;
    listByMigration(migrationId: string): Promise<MigrationTask[]>;
  };
  attempts: {
    create(input: { taskId: string; number: number; role: AttemptRole }): Promise<TaskAttempt>;
    update(
      id: string,
      patch: Patch<TaskAttempt, "status" | "feedback" | "gate" | "agentSessionId" | "finishedAt">,
    ): Promise<TaskAttempt>;
    listByTask(taskId: string): Promise<TaskAttempt[]>;
  };
  events: {
    append(scope: { migrationId: string }, type: string, payload: unknown): Promise<string>;
    list(
      scope: { migrationId: string },
      type?: string,
    ): Promise<{ id: string; type: string; payload: unknown; createdAt: number }[]>;
  };
};
