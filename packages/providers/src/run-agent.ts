import {
  type AgentEvent,
  type AgentTask,
  type Cases,
  addUsage,
  emptyUsage,
  ignore,
  match,
} from "@arch/schema";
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
  const record: Cases<"type", AgentEvent, void> = {
    message: (event) => {
      outcome.message = event.text;
    },
    usage: (event) => {
      if (event.partial) running = { ...emptyUsage(), ...countedTokens(event) };
      else final = addUsage(final ?? emptyUsage(), event);
    },
    "rate-limited": (event) => {
      outcome.rateLimited =
        event.retryAfterMs === undefined ? {} : { retryAfterMs: event.retryAfterMs };
    },
    session: (event) => {
      outcome.sessionId = event.id;
    },
    error: (event) => {
      outcome.errors.push(event.message);
    },
    done: (event) => {
      outcome.exitCode = event.exitCode;
    },
    progress: ignore,
    tool: ignore,
  };
  try {
    for await (const event of agent.run(task, signal)) {
      onEvent?.(event);
      match(event, "type", record);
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
