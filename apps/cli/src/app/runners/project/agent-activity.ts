import { type AgentEvent, type Cases, ignore, match } from "@arch/schema";

const ACTIVITY: Cases<"type", AgentEvent, string | undefined> = {
  tool: (event) => event.name.replace(/^mcp__arch__/, ""),
  progress: (event) => event.text.split("\n")[0],
  message: ignore,
  usage: ignore,
  "rate-limited": ignore,
  session: ignore,
  error: ignore,
  done: ignore,
};

export const agentActivity = (event: AgentEvent): string | undefined =>
  match(event, "type", ACTIVITY);

export const reportActivity =
  (onActivity: ((text: string) => void) | undefined) =>
  (event: AgentEvent): void => {
    const activity = agentActivity(event);
    if (activity) onActivity?.(activity);
  };
