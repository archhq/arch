import type { Impact, Patch, ProposalStatus, ProviderProfile } from "@arch/schema";
import { type SqliteStore, openStore, projectStatePath } from "@arch/store";
import type { AgentOutcome } from "@arch/providers";

export type EditRecord = {
  run(profile: ProviderProfile): Promise<string>;
  finish(runId: string, agent: AgentOutcome, ok: boolean): Promise<void>;
  propose(runId: string, prompt: string, patch: Patch, impact: Impact): Promise<string>;
  decide(proposalId: string, status: Exclude<ProposalStatus, "pending">): Promise<void>;
  close(): void;
};

/** Keeps each edit run and proposal in the project's .arch/state.db. */
export const openEditRecord = (root: string, now: () => number): EditRecord => {
  const store: SqliteStore = openStore(projectStatePath(root));
  return {
    run: async (profile) =>
      (await store.runs.create({ kind: "edit", provider: profile.name, model: profile.model })).id,
    finish: async (runId, agent, ok) => {
      await store.runs.update(runId, {
        status: ok ? "done" : "failed",
        finishedAt: now(),
        inputTokens: agent.inputTokens,
        cachedInputTokens: agent.cachedInputTokens,
        outputTokens: agent.outputTokens,
      });
    },
    propose: async (runId, prompt, patch, impact) =>
      (await store.proposals.create({ runId, prompt, patch, impact })).id,
    decide: async (proposalId, status) => {
      await store.proposals.update(proposalId, { status, decidedAt: now() });
    },
    close: () => store.close(),
  };
};
