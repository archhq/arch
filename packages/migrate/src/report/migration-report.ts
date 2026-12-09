import type {
  MigrationStatus,
  MigrationTask,
  TaskAttempt,
  TaskStatus,
  TokenUsage,
  Violation,
} from "@arch/schema";

export type TaskRow = {
  key: string;
  title: string;
  status: TaskStatus;
  attempts: number;
  commitSha: string | null;
  durationMs: number | null;
};

export type MigrationReport = {
  migrationId: string;
  branch: string;
  baseSha: string;
  status: MigrationStatus;
  summary: string;
  tasks: TaskRow[];
  attempts: number;
  usage: TokenUsage;
  durationMs: number;
  violations: { before: number; after: number; remaining: string[] };
  /** Files whose facts no longer match the code in the branch; empty when everything is as scanned. */
  staleFiles: string[];
  /** Tasks that did not run because something they depend on did not finish. */
  blocked: string[];
};

export type ReportInput = {
  migration: { id: string; branch: string; baseSha: string; startedAt: number };
  status: MigrationStatus;
  tasks: readonly MigrationTask[];
  attempts: ReadonlyMap<string, readonly TaskAttempt[]>;
  usage: TokenUsage;
  now: number;
  before: readonly Violation[];
  after: readonly Violation[];
  staleFiles: readonly string[];
  blocked: readonly string[];
};

const MAX_REMAINING = 20;

const describe = (violation: Violation): string => {
  const evidence = violation.evidence[0]!;
  const where =
    evidence.kind === "edge"
      ? `${evidence.file}:${evidence.line}`
      : evidence.kind === "file"
        ? evidence.file
        : `arch/spec.js ${evidence.path}`;
  return `${violation.rule}: ${violation.message} (${where})`;
};

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

const summaryOf = (input: ReportInput, attempts: number): string => {
  const committed = input.tasks.filter((task) => task.status === "committed").length;
  const parts = [
    `${committed} of ${plural(input.tasks.length, "task")} committed`,
    plural(attempts, "attempt"),
    `violations ${input.before.length} → ${input.after.length}`,
  ];
  if (input.blocked.length > 0) parts.push(`${input.blocked.length} blocked`);
  return parts.join(", ");
};

export const buildReport = (input: ReportInput): MigrationReport => {
  const rows = input.tasks.map((task): TaskRow => {
    const made = input.attempts.get(task.id) ?? [];
    return {
      key: task.key,
      title: task.title,
      status: task.status,
      attempts: made.length,
      commitSha: task.commitSha,
      durationMs:
        task.startedAt !== null && task.finishedAt !== null
          ? task.finishedAt - task.startedAt
          : null,
    };
  });
  const attempts = rows.reduce((sum, row) => sum + row.attempts, 0);
  return {
    migrationId: input.migration.id,
    branch: input.migration.branch,
    baseSha: input.migration.baseSha,
    status: input.status,
    summary: summaryOf(input, attempts),
    tasks: rows,
    attempts,
    usage: input.usage,
    durationMs: input.now - input.migration.startedAt,
    violations: {
      before: input.before.length,
      after: input.after.length,
      remaining: input.after.slice(0, MAX_REMAINING).map(describe),
    },
    staleFiles: [...input.staleFiles],
    blocked: [...input.blocked],
  };
};
