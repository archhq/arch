import { createPlanHandlers, createSpecHandlers, startSessionHost } from "@arch/mcp";
import { PLAN_SYSTEM_PROMPT } from "@arch/migrate";
import { type AgentOutcome, runAgent } from "@arch/providers";
import type { ProviderProfile } from "@arch/schema";
import type { RulesResult } from "@arch/rules";
import { sessionsPath } from "@arch/store";
import { adapterFor } from "@/features/provider-setup/lib/adapter-for.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { createReadingHandlers } from "@/app/runners/project/reading-handlers.ts";
import type { PlanProposals } from "./plan-proposals.ts";

export const PLAN_TIMEOUT_MS = 15 * 60_000;

export type PlanAgentRequest = {
  profile: ProviderProfile;
  root: string;
  /** The spec file the agent reads: the spec the code has to match. */
  specPath: string;
  prompt: string;
  result: RulesResult;
  proposals: PlanProposals;
};

/** Runs the plan role with read-only access to the spec, the facts and the rules, and a submit_plan tool. */
export const runPlanAgent = async (
  ctx: CliContext,
  request: PlanAgentRequest,
): Promise<AgentOutcome> => {
  const sessionsDir = sessionsPath(ctx.paths);
  const host = await startSessionHost({
    handlers: {
      ...createSpecHandlers(request.specPath),
      ...createReadingHandlers(request.result),
      ...createPlanHandlers(request.proposals.submit),
    },
    dir: sessionsDir,
  });
  try {
    return await runAgent(
      adapterFor(ctx, request.profile),
      {
        kind: "plan",
        cwd: request.root,
        systemPrompt: PLAN_SYSTEM_PROMPT,
        prompt: request.prompt,
        mcpSession: host.sessionId,
        mcp: {
          ...ctx.mcpCommand,
          args: [...ctx.mcpCommand.args, "--session", host.sessionId],
          sessionsDir,
        },
        access: "read",
        timeoutMs: PLAN_TIMEOUT_MS,
        ...(request.profile.model ? { model: request.profile.model } : {}),
      },
      new AbortController().signal,
    );
  } finally {
    await host.close();
  }
};
