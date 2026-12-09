import { join } from "node:path";
import { readFacts } from "@arch/facts";
import { checkRules } from "@arch/rules";
import type { Facts, GateResult, MigrationTask, PlanTask, TaskAttempt } from "@arch/schema";
import { assembleGate } from "../gate/assemble-gate.ts";
import { type GateOutcome, runGates } from "../gate/run-gates.ts";
import {
  FIX_SYSTEM_PROMPT,
  MIGRATE_SYSTEM_PROMPT,
  buildTaskPrompt,
} from "../prompt/task-prompt.ts";
import { changedFiles, discardChanges } from "./changed-files.ts";
import { commitTask } from "./commit-task.ts";
import type { RunContext } from "./run-context.ts";
import type { PauseDecision, TaskRunResult } from "./types.ts";

export type TaskOutcome = "committed" | "skipped" | "stopped";

export type ExecuteOptions = {
  /** An attempt whose agent had already reported when the run was interrupted: only its gates are left. */
  rerun?: TaskAttempt;
};

export const planTaskOf = (task: MigrationTask): PlanTask => ({
  id: task.key,
  title: task.title,
  goal: task.goal,
  ruleIds: task.ruleIds,
  resolves: task.resolves,
  files: task.files,
  dependsOn: task.dependsOn,
});

const factsAt = (worktree: string): Facts => {
  const read = readFacts(join(worktree, "arch", "facts.json"));
  if (read.kind !== "ok") {
    throw new Error(
      `the worktree has no usable arch/facts.json (${read.kind === "invalid" ? read.message : "missing"})`,
    );
  }
  return read.facts;
};

const agentFailure = (run: TaskRunResult): GateResult =>
  assembleGate([
    {
      id: "agent",
      name: "agent",
      ok: false,
      summary: run.ok
        ? "the agent finished without calling report_task_done"
        : (run.error ?? "the agent failed"),
      details: [],
    },
  ]);

const withHint = (feedback: string, decision: Extract<PauseDecision, { kind: "retry" }>): string =>
  decision.hint ? `${feedback}\nThe user adds: ${decision.hint}` : feedback;

/**
 * One task: the migrate role works, the gates check, and a task that fails goes to the fix role with what
 * failed, up to maxAttempts times. Then the person decides; nothing is retried forever.
 */
export const executeTask = async (
  ctx: RunContext,
  initial: MigrationTask,
  position: { index: number; total: number },
  options: ExecuteOptions = {},
): Promise<TaskOutcome> => {
  const { store, ports, migration } = ctx;
  const worktree = migration.worktreePath;
  const env = ports.env;
  const startFacts = factsAt(worktree);
  const before = checkRules({
    spec: ctx.spec,
    facts: startFacts,
    unmapped: ctx.config.unmapped,
  }).violations;
  let task = initial;
  let pendingRerun = options.rerun;
  let number = (await store.attempts.listByTask(task.id)).reduce(
    (highest, attempt) => Math.max(highest, attempt.number),
    0,
  );
  let feedback: string | undefined;
  let failedInRound = 0;
  await store.tasks.update(task.id, { status: "running", startedAt: task.startedAt ?? ctx.now() });

  const stop = async (attempt: TaskAttempt | undefined): Promise<TaskOutcome> => {
    if (attempt) {
      await store.attempts.update(attempt.id, {
        status: "failed",
        feedback: "interrupted",
        finishedAt: ctx.now(),
      });
    }
    await store.tasks.update(task.id, { status: "paused" });
    await ctx.emit({ type: "task.paused", task: task.key });
    return "stopped";
  };

  for (;;) {
    await ports.waitIfPaused?.();
    if (ctx.signal.aborted) return stop(undefined);
    let attempt: TaskAttempt;
    let run: TaskRunResult | undefined;
    if (pendingRerun) {
      attempt = pendingRerun;
      pendingRerun = undefined;
    } else {
      const role = feedback === undefined ? "migrate" : "fix";
      number++;
      attempt = await store.attempts.create({ taskId: task.id, number, role });
      await store.tasks.update(task.id, { status: "running" });
      await ctx.emit({ type: "task.started", task: task.key, attempt: number, role });
      run = await ports.runTask({
        role,
        task,
        systemPrompt: role === "fix" ? FIX_SYSTEM_PROMPT : MIGRATE_SYSTEM_PROMPT,
        prompt: buildTaskPrompt({
          spec: ctx.spec,
          facts: startFacts,
          task: planTaskOf(task),
          position: position.index + 1,
          total: position.total,
          ...(feedback === undefined ? {} : { feedback }),
        }),
        cwd: worktree,
        signal: ctx.signal,
        onActivity: (text) => void ctx.emit({ type: "agent.activity", task: task.key, text }),
      });
      ctx.addUsage(run.usage);
      if (ctx.signal.aborted) return stop(attempt);
      if (run.report) {
        await ctx.emit({
          type: "task.reported",
          task: task.key,
          attempt: number,
          summary: run.report.summary,
        });
      }
    }

    let outcome: GateOutcome;
    if (run && !run.report) {
      outcome = { result: agentFailure(run) };
    } else {
      await store.tasks.update(task.id, { status: "gate" });
      outcome = await runGates(
        { task: planTaskOf(task), before, commands: ctx.config.validate },
        {
          changedFiles: async () => changedFiles(worktree, env),
          scan: () => ports.scan(startFacts, ctx.signal),
          violations: (facts) =>
            checkRules({ spec: ctx.spec, facts, unmapped: ctx.config.unmapped }).violations,
          runCommand: ports.runCommand,
          cwd: worktree,
          signal: ctx.signal,
          onStage: (stage) => void ctx.emit({ type: "gate.stage", task: task.key, stage }),
        },
      );
      if (ctx.signal.aborted) return stop(attempt);
    }
    const { result } = outcome;
    await store.attempts.update(attempt.id, {
      status: result.passed ? "passed" : "failed",
      feedback: result.passed ? null : result.feedback,
      gate: result,
      ...(run?.sessionId ? { agentSessionId: run.sessionId } : {}),
      finishedAt: ctx.now(),
    });
    await ctx.emit({ type: "gate.result", task: task.key, attempt: attempt.number, result });

    if (result.passed) {
      const sha = commitTask({
        worktree,
        migrationId: migration.id,
        key: task.key,
        title: task.title,
        facts: outcome.facts ?? startFacts,
        ...(env ? { env } : {}),
      });
      await store.tasks.update(task.id, {
        status: "committed",
        commitSha: sha,
        finishedAt: ctx.now(),
      });
      await ctx.emit({ type: "task.committed", task: task.key, sha });
      return "committed";
    }

    feedback = result.feedback;
    failedInRound++;
    if (failedInRound < ctx.config.migrate.maxAttempts) continue;

    await store.tasks.update(task.id, { status: "paused" });
    await ctx.emit({ type: "task.paused", task: task.key });
    const decision = await ports.decide({
      task,
      attempts: await store.attempts.listByTask(task.id),
      feedback,
    });
    if (decision.kind === "stop") return "stopped";
    if (decision.kind === "skip") {
      discardChanges(worktree, env);
      await store.tasks.update(task.id, { status: "skipped", finishedAt: ctx.now() });
      await ctx.emit({ type: "task.skipped", task: task.key });
      return "skipped";
    }
    failedInRound = 0;
    if (decision.kind === "change") {
      task = await store.tasks.update(task.id, { goal: decision.goal });
    } else {
      feedback = withHint(feedback, decision);
    }
  }
};
