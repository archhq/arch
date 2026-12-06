import { type AgentEvent, type AgentTask, addUsage, emptyUsage } from "@arch/schema";
import type { ProviderAdapter } from "./adapter.ts";

export type AgentOutcome = {
  message?: string;
  exitCode: number;
  errors: string[];
  rateLimited?: { retryAfterMs?: number };
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  sessionId?: string;
  ok: boolean;
};

const countedTokens = (event: {
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
}) => ({
  inputTokens: event.inputTokens ?? 0,
  outputTokens: event.outputTokens ?? 0,
  cachedInputTokens: event.cachedInputTokens ?? 0,
});

export async function runAgent(
  agent: Pick<ProviderAdapter, "run">,
  task: AgentTask,
  signal: AbortSignal,
  onEvent?: (event: AgentEvent) => void,
): Promise<AgentOutcome> {
  const outcome: AgentOutcome = {
    exitCode: 1,
    errors: [],
    inputTokens: 0,
    outputTokens: 0,
    cachedInputTokens: 0,
    ok: false,
  };
  let running = emptyUsage();
  let final: ReturnType<typeof emptyUsage> | undefined;
  try {
    for await (const event of agent.run(task, signal)) {
      onEvent?.(event);
      switch (event.type) {
        case "message":
          outcome.message = event.text;
          break;
        case "usage":
          if (event.partial) running = { ...emptyUsage(), ...countedTokens(event) };
          else final = addUsage(final ?? emptyUsage(), event);
          break;
        case "rate-limited":
          outcome.rateLimited =
            event.retryAfterMs === undefined ? {} : { retryAfterMs: event.retryAfterMs };
          break;
        case "session":
          outcome.sessionId = event.id;
          break;
        case "error":
          outcome.errors.push(event.message);
          break;
        case "done":
          outcome.exitCode = event.exitCode;
          break;
        default:
          break;
      }
    }
  } catch (error) {
    outcome.errors.push((error as Error).message);
  }
  const total = final ?? running;
  outcome.inputTokens = total.inputTokens;
  outcome.outputTokens = total.outputTokens;
  outcome.cachedInputTokens = total.cachedInputTokens;
  outcome.ok = outcome.exitCode === 0 && outcome.errors.length === 0 && !outcome.rateLimited;
  return outcome;
}
