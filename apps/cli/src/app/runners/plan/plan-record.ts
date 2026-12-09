import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { AgentOutcome } from "@arch/providers";
import { type Migration, type Plan, type ProviderProfile, newId } from "@arch/schema";
import { type SqliteStore, openStore, projectStatePath } from "@arch/store";

export const migrationDir = (root: string, migrationId: string): string =>
  join(root, ".arch", "migrations", migrationId);

/** Where the spec the migration moves the code to is kept until the worktree takes it. */
export const stagedSpecPath = (root: string, migrationId: string): string =>
  join(migrationDir(root, migrationId), "spec.js");

export type NewPlannedMigration = {
  plan: Plan;
  branchPrefix: string;
  baseSha: string;
  proposalId?: string | null;
  /** Writes the final spec.js to the given path, starting from a copy of the one in the working copy. */
  stageSpec(path: string): Promise<void>;
};

export type PlanRecord = {
  run(profile: ProviderProfile): Promise<string>;
  finish(runId: string, agent: AgentOutcome, ok: boolean): Promise<void>;
  plan(input: NewPlannedMigration, specPath: string): Promise<Migration>;
  close(): void;
};

export const openPlanRecord = (root: string, now: () => number): PlanRecord => {
  const store: SqliteStore = openStore(projectStatePath(root));
  return {
    run: async (profile) =>
      (await store.runs.create({ kind: "plan", provider: profile.name, model: profile.model })).id,
    finish: async (runId, agent, ok) => {
      await store.runs.update(runId, {
        status: ok ? "done" : "failed",
        finishedAt: now(),
        inputTokens: agent.inputTokens,
        cachedInputTokens: agent.cachedInputTokens,
        outputTokens: agent.outputTokens,
      });
    },
    plan: async (input, specPath) => {
      const id = newId();
      const staged = stagedSpecPath(root, id);
      mkdirSync(dirname(staged), { recursive: true });
      copyFileSync(specPath, staged);
      await input.stageSpec(staged);
      const migration = await store.migrations.create({
        id,
        proposalId: input.proposalId ?? null,
        branch: `${input.branchPrefix}${id.replaceAll("-", "").slice(-8)}`,
        worktreePath: join(root, ".arch", "worktrees", id),
        baseSha: input.baseSha,
      });
      await store.tasks.createMany(id, input.plan.tasks);
      return migration;
    },
    close: () => store.close(),
  };
};
