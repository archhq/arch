import { EDIT_SYSTEM_PROMPT } from "@arch/facts";
import {
  type AskUserInput,
  createEditHandlers,
  createSpecHandlers,
  startSessionHost,
} from "@arch/mcp";
import { type AgentOutcome, runAgent } from "@arch/providers";
import type { ProviderProfile } from "@arch/schema";
import { sessionsPath } from "@arch/store";
import { adapterFor } from "@/features/provider-setup/lib/adapter-for.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { interruptSignal } from "@/shared/lib/interrupt-signal.ts";
import { reportActivity } from "@/app/runners/project/agent-activity.ts";
import { type AcceptedPatch, type EditState, createEditProposals } from "./edit-ports.ts";

export const EDIT_TIMEOUT_MS = 15 * 60_000;

export type PatchRequest = {
  profile: ProviderProfile;
  root: string;
  specPath: string;
  prompt: string;
  state: EditState;
  ask: (input: AskUserInput) => Promise<string | undefined>;
};

export type PatchOutcome = {
  accepted?: AcceptedPatch;
  attempts: number;
  issues: string[];
  agent: AgentOutcome;
};

export const proposePatch = async (
  ctx: CliContext,
  request: PatchRequest,
): Promise<PatchOutcome> => {
  const proposals = createEditProposals(request.state, request.ask);
  const sessionsDir = sessionsPath(ctx.paths);
  const host = await startSessionHost({
    handlers: { ...createSpecHandlers(request.specPath), ...createEditHandlers(proposals.ports) },
    dir: sessionsDir,
  });
  const interrupt = interruptSignal(ctx);
  try {
    const agent = await runAgent(
      adapterFor(ctx, request.profile),
      {
        kind: "edit",
        cwd: request.root,
        systemPrompt: EDIT_SYSTEM_PROMPT,
        prompt: request.prompt,
        mcpSession: host.sessionId,
        mcp: {
          ...ctx.mcpCommand,
          args: [...ctx.mcpCommand.args, "--session", host.sessionId],
          sessionsDir,
        },
        access: "read",
        timeoutMs: EDIT_TIMEOUT_MS,
        ...(request.profile.model ? { model: request.profile.model } : {}),
      },
      interrupt.signal,
      reportActivity(ctx.onActivity),
    );
    const accepted = proposals.accepted();
    return {
      ...(accepted ? { accepted } : {}),
      attempts: proposals.attempts(),
      issues: proposals.lastIssues().length > 0 ? proposals.lastIssues() : agent.errors,
      agent,
    };
  } finally {
    interrupt.release();
    await host.close();
  }
};
