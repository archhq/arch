import { createFixedSpecHandlers, createPlanHandlers, startSessionHost } from "@arch/mcp";
import { PLAN_SYSTEM_PROMPT } from "@arch/migrate";
import { type AgentOutcome, runAgent } from "@arch/providers";
import type { ProviderProfile, Spec } from "@arch/schema";
import type { RulesResult } from "@arch/rules";
import { sessionsPath } from "@arch/store";
import { adapterFor } from "@/features/provider-setup/lib/adapter-for.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { interruptSignal } from "@/shared/lib/interrupt-signal.ts";
import { reportActivity } from "@/app/runners/project/agent-activity.ts";
import { createReadingHandlers } from "@/app/runners/project/reading-handlers.ts";
import type { PlanProposals } from "./plan-proposals.ts";

export const PLAN_TIMEOUT_MS = 15 * 60_000;

export type PlanAgentRequest = {
  profile: ProviderProfile;
  root: string;
  spec: Spec;
  prompt: string;
  result: RulesResult;
  proposals: PlanProposals;
};

export const runPlanAgent = async (
  ctx: CliContext,
  request: PlanAgentRequest,
): Promise<AgentOutcome> => {
  const sessionsDir = sessionsPath(ctx.paths);
  const host = await startSessionHost({
    handlers: {
      ...createFixedSpecHandlers(request.spec),
      ...createReadingHandlers(request.result),
      ...createPlanHandlers(request.proposals.submit),
    },
    dir: sessionsDir,
  });
  const interrupt = interruptSignal(ctx);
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
      interrupt.signal,
      reportActivity(ctx.onActivity),
    );
  } finally {
    interrupt.release();
    await host.close();
  }
};
