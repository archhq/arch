import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const runs = sqliteTable(
  "runs",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    provider: text("provider").notNull(),
    model: text("model"),
    status: text("status").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    cachedInputTokens: integer("cached_input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    summary: text("summary"),
    startedAt: integer("started_at").notNull(),
    finishedAt: integer("finished_at"),
  },
  (t) => [index("runs_started_idx").on(t.startedAt)],
);

export const proposals = sqliteTable(
  "proposals",
  {
    id: text("id").primaryKey(),
    runId: text("run_id").references(() => runs.id, { onDelete: "set null" }),
    prompt: text("prompt").notNull(),
    patch: text("patch").notNull(),
    impact: text("impact"),
    status: text("status").notNull(),
    createdAt: integer("created_at").notNull(),
    decidedAt: integer("decided_at"),
  },
  (t) => [index("proposals_created_idx").on(t.createdAt)],
);

export const migrations = sqliteTable(
  "migrations",
  {
    id: text("id").primaryKey(),
    proposalId: text("proposal_id").references(() => proposals.id, { onDelete: "set null" }),
    branch: text("branch").notNull(),
    worktreePath: text("worktree_path").notNull(),
    baseSha: text("base_sha").notNull(),
    status: text("status").notNull(),
    summary: text("summary"),
    startedAt: integer("started_at").notNull(),
    finishedAt: integer("finished_at"),
  },
  (t) => [index("migrations_started_idx").on(t.startedAt)],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    migrationId: text("migration_id")
      .notNull()
      .references(() => migrations.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    goal: text("goal").notNull(),
    ruleIds: text("rule_ids").notNull(),
    files: text("files").notNull(),
    dependsOn: text("depends_on").notNull(),
    resolves: text("resolves").notNull(),
    status: text("status").notNull(),
    commitSha: text("commit_sha"),
    startedAt: integer("started_at"),
    finishedAt: integer("finished_at"),
  },
  (t) => [uniqueIndex("tasks_migration_key_idx").on(t.migrationId, t.key)],
);

export const attempts = sqliteTable(
  "attempts",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    runId: text("run_id").references(() => runs.id, { onDelete: "set null" }),
    number: integer("number").notNull(),
    role: text("role").notNull(),
    status: text("status").notNull(),
    feedback: text("feedback"),
    gate: text("gate"),
    agentSessionId: text("agent_session_id"),
    startedAt: integer("started_at").notNull(),
    finishedAt: integer("finished_at"),
  },
  (t) => [uniqueIndex("attempts_task_number_idx").on(t.taskId, t.number)],
);

export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    migrationId: text("migration_id").references(() => migrations.id, { onDelete: "cascade" }),
    runId: text("run_id").references(() => runs.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    payload: text("payload").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("events_migration_idx").on(t.migrationId, t.id),
    index("events_run_idx").on(t.runId, t.id),
    check("events_scope_check", sql`${t.migrationId} IS NOT NULL OR ${t.runId} IS NOT NULL`),
  ],
);

export const kv = sqliteTable("kv", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  createdAt: integer("created_at").notNull(),
});
