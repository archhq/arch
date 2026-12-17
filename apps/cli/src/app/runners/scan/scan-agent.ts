import type { BatchRun, RunBatch } from "@arch/facts";
import { createScanHandlers, startSessionHost } from "@arch/mcp";
import { runAgent } from "@arch/providers";
import type { ProviderProfile } from "@arch/schema";
import { sessionsPath } from "@arch/store";
import { adapterFor } from "@/features/provider-setup/lib/adapter-for.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { reportActivity } from "@/app/runners/project/agent-activity.ts";

export const SCAN_TIMEOUT_MS = 10 * 60_000;

export const createScanAgent = (
  ctx: CliContext,
  profile: ProviderProfile,
  root: string,
): RunBatch => {
  const adapter = adapterFor(ctx, profile);
  const sessionsDir = sessionsPath(ctx.paths);
  const model = profile.fastModel ?? profile.model;
  return async (request, onProgress, signal): Promise<BatchRun> => {
    const host = await startSessionHost({
      handlers: createScanHandlers(request.onReport),
      dir: sessionsDir,
    });
    try {
      const outcome = await runAgent(
        adapter,
        {
          kind: "scan",
          cwd: root,
          systemPrompt: request.systemPrompt,
          prompt: request.prompt,
          mcpSession: host.sessionId,
          mcp: {
            ...ctx.mcpCommand,
            args: [...ctx.mcpCommand.args, "--session", host.sessionId],
            sessionsDir,
          },
          access: "read",
          timeoutMs: SCAN_TIMEOUT_MS,
          ...(model ? { model } : {}),
        },
        signal,
        reportActivity(onProgress),
      );
      const usage = {
        inputTokens: outcome.inputTokens,
        outputTokens: outcome.outputTokens,
        cachedInputTokens: outcome.cachedInputTokens,
      };
      if (outcome.ok) return { ok: true, usage };
      const error = outcome.rateLimited
        ? "rate limited"
        : (outcome.errors[0] ?? `exit code ${outcome.exitCode}`);
      return { ok: false, error, usage };
    } finally {
      await host.close();
    }
  };
};
