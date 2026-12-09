import { join } from "node:path";
import { checkFreshness, parseFactsText, readFacts, readProjectSources } from "@arch/facts";
import { checkRules } from "@arch/rules";
import type { Facts, TaskAttempt, Violation } from "@arch/schema";
import { git } from "../git/git.ts";
import type { RunContext } from "../run/run-context.ts";
import type { RunProgress } from "../run/run-migration.ts";
import { type MigrationReport, buildReport } from "./migration-report.ts";

/** The facts the plan was made from: they are in the first commit after the base, with the new spec. */
const baseFacts = (ctx: RunContext): Facts | undefined => {
  const { worktreePath, baseSha } = ctx.migration;
  const first = git(worktreePath, ["rev-list", "--reverse", `${baseSha}..HEAD`], ctx.ports.env);
  const sha = first.ok ? first.stdout.split("\n")[0] : undefined;
  if (!sha) return undefined;
  const shown = git(worktreePath, ["show", `${sha}:arch/facts.json`], ctx.ports.env);
  if (!shown.ok) return undefined;
  const parsed = parseFactsText(shown.stdout);
  return parsed.kind === "ok" ? parsed.facts : undefined;
};

const violationsOn = (ctx: RunContext, facts: Facts | undefined): Violation[] =>
  facts ? checkRules({ spec: ctx.spec, facts, unmapped: ctx.config.unmapped }).violations : [];

/**
 * The end of a run. When every task is committed it checks the branch as arch check would (the rules on the
 * committed facts, and whether the facts still match the files), then records the status and the report.
 * A run that stopped or left tasks behind is paused, so `arch migrate --resume` can go on.
 */
export const finishMigration = async (
  ctx: RunContext,
  progress: RunProgress,
): Promise<MigrationReport> => {
  const { migration, store } = ctx;
  const worktree = migration.worktreePath;
  const facts = readFacts(join(worktree, "arch", "facts.json"));
  const current = facts.kind === "ok" ? facts.facts : undefined;
  const staleFiles =
    current && progress.completed
      ? (() => {
          const freshness = checkFreshness(
            current,
            readProjectSources(worktree, { ...ctx.config, roles: {} }).files,
          );
          return [...freshness.changed, ...freshness.added, ...freshness.deleted].sort();
        })()
      : [];
  const tasks = await store.tasks.listByMigration(migration.id);
  const attempts = new Map<string, TaskAttempt[]>();
  for (const task of tasks) attempts.set(task.id, await store.attempts.listByTask(task.id));
  const status = progress.completed ? "done" : "paused";
  const report = buildReport({
    migration: { ...migration, startedAt: migration.startedAt },
    status,
    tasks,
    attempts,
    usage: progress.usage,
    now: ctx.now(),
    before: violationsOn(ctx, baseFacts(ctx)),
    after: violationsOn(ctx, current),
    staleFiles,
    blocked: progress.blocked,
  });
  await store.migrations.update(migration.id, {
    status,
    summary: report.summary,
    ...(progress.completed ? { finishedAt: ctx.now() } : {}),
  });
  await ctx.emit({ type: "migration.finished", status, summary: report.summary });
  return report;
};
