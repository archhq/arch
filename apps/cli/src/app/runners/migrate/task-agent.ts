import { join } from "node:path";
import { readFacts } from "@arch/facts";
import { createSpecHandlers, createTaskHandlers, startSessionHost } from "@arch/mcp";
import type { TaskRunRequest, TaskRunResult } from "@arch/migrate";
import { runAgent } from "@arch/providers";
import { checkRules } from "@arch/rules";
import type { ArchConfig, AttemptRole, ProviderProfile, TaskReport } from "@arch/schema";
import { sessionsPath } from "@arch/store";
import { adapterFor } from "@/features/provider-setup/lib/adapter-for.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { createReadingHandlers } from "@/app/runners/project/reading-handlers.ts";
import type { Spec } from "@arch/schema";

export const TASK_TIMEOUT_MS = 30 * 60_000;

export type TaskAgentOptions = {
  profiles: Record<AttemptRole, ProviderProfile>;
  spec: Spec;
  unmapped: ArchConfig["unmapped"];
};

const activityOf = (event: { type: string; name?: string; text?: string }): string | undefined =>
  event.type === "tool"
    ? event.name?.replace(/^mcp__arch__/, "")
    : event.type === "progress"
      ? event.text?.split("\n")[0]
      : undefined;

/** Runs the migrate or fix role in the worktree with write access, and collects what it reports. */
export const createTaskRunner =
  (ctx: CliContext, options: TaskAgentOptions) =>
  async (request: TaskRunRequest): Promise<TaskRunResult> => {
    const profile = options.profiles[request.role];
    const facts = readFacts(join(request.cwd, "arch", "facts.json"));
    let report: TaskReport | undefined;
    const sessionsDir = sessionsPath(ctx.paths);
    const host = await startSessionHost({
      handlers: {
        ...createSpecHandlers(join(request.cwd, "arch", "spec.js")),
        ...(facts.kind === "ok"
          ? createReadingHandlers(
              checkRules({ spec: options.spec, facts: facts.facts, unmapped: options.unmapped }),
            )
          : {}),
        ...createTaskHandlers((received) => {
          report = received;
        }),
      },
      dir: sessionsDir,
    });
    try {
      const agent = await runAgent(
        adapterFor(ctx, profile),
        {
          kind: request.role,
          cwd: request.cwd,
          systemPrompt: request.systemPrompt,
          prompt: request.prompt,
          mcpSession: host.sessionId,
          mcp: {
            ...ctx.mcpCommand,
            args: [...ctx.mcpCommand.args, "--session", host.sessionId],
            sessionsDir,
          },
          access: "write",
          timeoutMs: TASK_TIMEOUT_MS,
          ...(profile.model ? { model: profile.model } : {}),
        },
        request.signal,
        (event) => {
          const activity = activityOf(event as { type: string; name?: string; text?: string });
          if (activity) request.onActivity(activity);
        },
      );
      const error = agent.rateLimited
        ? "rate limited"
        : (agent.errors[0] ?? (agent.exitCode === 0 ? undefined : `exit code ${agent.exitCode}`));
      return {
        ok: agent.ok,
        ...(report ? { report } : {}),
        ...(error ? { error } : {}),
        usage: {
          inputTokens: agent.inputTokens,
          outputTokens: agent.outputTokens,
          cachedInputTokens: agent.cachedInputTokens,
        },
        ...(agent.sessionId ? { sessionId: agent.sessionId } : {}),
      };
    } finally {
      await host.close();
    }
  };
