import { basename } from "node:path";
import { MCP_SERVER_NAME } from "@arch/mcp";
import { type AgentEvent, type Cases, match } from "@arch/schema";

type Block = { type: string; text?: string; name?: string; input?: Record<string, unknown> };
type Line =
  | {
      type: "system";
      subtype: string;
      session_id?: string;
      mcp_servers?: { name: string; status: string }[];
    }
  | { type: "assistant"; message: { id?: string; content: Block[]; usage?: ClaudeUsage } }
  | { type: "user" }
  | {
      type: "rate_limit_event";
      rate_limit_info?: { status?: string; resetsAt?: number };
    }
  | {
      type: "result";
      subtype: string;
      is_error?: boolean;
      result?: string;
      usage?: ClaudeUsage;
    };

type ClaudeUsage = {
  input_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  output_tokens?: number;
};

const claudeUsage = (u: ClaudeUsage) => ({
  inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
  outputTokens: u.output_tokens ?? 0,
  cachedInputTokens: u.cache_read_input_tokens ?? 0,
});

const short = (s: string, n = 80) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

type ToolInput = Record<string, unknown>;

const TOOL_DESCRIPTIONS: Record<string, (input: ToolInput) => string | undefined> = {
  Read: (i) => (typeof i.file_path === "string" ? `reading ${basename(i.file_path)}` : undefined),
  Grep: (i) =>
    typeof i.pattern === "string" ? `searching ${short(JSON.stringify(i.pattern), 40)}` : undefined,
  Glob: (i) => (typeof i.pattern === "string" ? `listing ${i.pattern}` : undefined),
  Bash: (i) => (typeof i.command === "string" ? `running ${short(i.command, 60)}` : undefined),
};

const describeTool = (block: Block): string | undefined =>
  Object.hasOwn(TOOL_DESCRIPTIONS, block.name ?? "")
    ? TOOL_DESCRIPTIONS[block.name!]!(block.input ?? {})
    : undefined;

const USAGE_LIMIT = /usage limit|rate limit|limit reached|too many requests|overloaded/i;
const NOT_LOGGED_IN =
  /not logged in|please run \/login|invalid api key|authentication|unauthorized|oauth/i;

export const createClaudeStreamParser = (loginHint: string) => {
  let gotResult = false;
  const perMessage = new Map<string, ReturnType<typeof claudeUsage>>();
  const stderr: string[] = [];

  const systemEvents = (d: Extract<Line, { type: "system" }>): AgentEvent[] => {
    if (d.subtype !== "init") return [];
    const out: AgentEvent[] = [];
    if (d.session_id) out.push({ type: "session", id: d.session_id });
    const server = d.mcp_servers?.find((mcp_server) => mcp_server.name === MCP_SERVER_NAME);
    if (server && server.status !== "connected") {
      out.push({
        type: "error",
        message: `${MCP_SERVER_NAME} MCP server did not start (status: ${server.status})`,
      });
    }
    return out;
  };

  const usageEvents = (d: Extract<Line, { type: "assistant" }>): AgentEvent[] => {
    if (!d.message?.usage) return [];
    perMessage.set(d.message.id ?? `m${perMessage.size}`, claudeUsage(d.message.usage));
    const total = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
    for (const m of perMessage.values()) {
      total.inputTokens += m.inputTokens;
      total.outputTokens += m.outputTokens;
      total.cachedInputTokens += m.cachedInputTokens;
    }
    return [{ type: "usage", partial: true, ...total }];
  };

  const blockEvents = (block: Block): AgentEvent[] => {
    if (block.type === "tool_use" && block.name) {
      const text = describeTool(block);
      return [
        { type: "tool", name: block.name },
        ...(text ? [{ type: "progress" as const, text }] : []),
      ];
    }
    if (block.type === "text" && block.text?.trim()) {
      return [{ type: "progress", text: short(block.text.trim().split("\n")[0]!) }];
    }
    return [];
  };

  const rateLimitEvents = (d: Extract<Line, { type: "rate_limit_event" }>): AgentEvent[] => {
    const info = d.rate_limit_info;
    if (info?.status !== "rejected") return [];
    const agentEvent: AgentEvent = { type: "rate-limited" };
    if (info.resetsAt) agentEvent.retryAfterMs = Math.max(0, info.resetsAt * 1000 - Date.now());
    return [agentEvent];
  };

  const resultOutcome = (d: Extract<Line, { type: "result" }>): AgentEvent[] => {
    if (!d.is_error && d.subtype === "success") {
      return d.result === undefined ? [] : [{ type: "message", text: d.result }];
    }
    const msg = d.result ?? d.subtype;
    if (USAGE_LIMIT.test(msg)) return [{ type: "rate-limited" }];
    if (NOT_LOGGED_IN.test(msg)) return [{ type: "error", message: `${msg} (${loginHint})` }];
    return [{ type: "error", message: `claude: ${msg}` }];
  };

  const LINE_EVENTS: Cases<"type", Line, AgentEvent[]> = {
    system: systemEvents,
    assistant: (d) => [...usageEvents(d), ...(d.message?.content ?? []).flatMap(blockEvents)],
    user: () => [],
    rate_limit_event: rateLimitEvents,
    result: (d) => {
      gotResult = true;
      return [
        ...(d.usage ? [{ type: "usage" as const, ...claudeUsage(d.usage) }] : []),
        ...resultOutcome(d),
      ];
    },
  };

  const line = (raw: string): AgentEvent[] => {
    let d: Line;
    try {
      d = JSON.parse(raw) as Line;
    } catch {
      return [];
    }
    return Object.hasOwn(LINE_EVENTS, d.type) ? match(d, "type", LINE_EVENTS) : [];
  };

  const exit = (code: number, timedOut: boolean): AgentEvent[] => {
    const out: AgentEvent[] = [];
    if (timedOut) out.push({ type: "error", message: "claude timed out" });
    else if (!gotResult) {
      const tail = stderr.slice(-5).join("\n").trim();
      if (NOT_LOGGED_IN.test(tail)) out.push({ type: "error", message: `${tail} (${loginHint})` });
      else if (USAGE_LIMIT.test(tail)) out.push({ type: "rate-limited" });
      else
        out.push({
          type: "error",
          message: `claude exited with code ${code}${tail ? `: ${tail}` : ""}`,
        });
    }
    out.push({ type: "done", exitCode: timedOut ? 124 : code });
    return out;
  };

  return { stderr, line, exit };
};
