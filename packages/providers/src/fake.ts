import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { MCP_SERVER_NAME, connectSession, createMcpServer } from "@arch/mcp";
import { type AgentEvent, type AgentTask, type ProviderProfile, Role } from "@arch/schema";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import type { AdapterEnv, AdapterFactory } from "./adapter.ts";

export const FakeRun = z.object({
  match: z
    .object({
      kind: Role.optional(),
      promptIncludes: z.string().optional(),
    })
    .optional(),
  events: z.array(z.record(z.string(), z.unknown())).default([]),
  calls: z
    .array(z.object({ tool: z.string(), args: z.record(z.string(), z.unknown()).default({}) }))
    .default([]),
  /** Files the run writes under the task's working folder, as an agent with write access would. */
  writes: z.record(z.string(), z.string()).default({}),
  message: z.string().optional(),
  exitCode: z.number().int().default(0),
  delayMs: z.number().int().min(0).default(0),
  repeat: z.boolean().default(false),
});
export type FakeRun = z.infer<typeof FakeRun>;
export type FakeRunInput = z.input<typeof FakeRun>;

export const FakeScript = z.object({
  version: z.string().default("0.0.0-fake"),
  loggedIn: z.boolean().default(true),
  runs: z.array(FakeRun).default([]),
});
export type FakeScript = z.infer<typeof FakeScript>;
export type FakeScriptInput = z.input<typeof FakeScript>;

export type FakeCall = { task: AgentTask; run: FakeRun | undefined };

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new Error("aborted"));
    const timeout = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timeout);
        reject(new Error("aborted"));
      },
      { once: true },
    );
  });

export const createFakeAdapter = (script: FakeScript, profile: Pick<ProviderProfile, "model">) => {
  const calls: FakeCall[] = [];
  const consumed = new Set<number>();

  const pick = (task: AgentTask): FakeRun | undefined => {
    for (const [index, run] of script.runs.entries()) {
      if (consumed.has(index)) continue;
      const match = run.match;
      if (match?.kind && match.kind !== task.kind) continue;
      if (match?.promptIncludes && !task.prompt.includes(match.promptIncludes)) continue;
      if (!run.repeat) consumed.add(index);
      return run;
    }
    return undefined;
  };

  async function* run(task: AgentTask, signal: AbortSignal): AsyncIterable<AgentEvent> {
    const scripted = pick(task);
    calls.push({ task, run: scripted });
    if (!scripted) {
      yield { type: "error", message: `fake provider: no scripted run for ${task.kind}` };
      yield { type: "done", exitCode: 1 };
      return;
    }
    if (scripted.delayMs) await sleep(scripted.delayMs, signal);
    for (const event of scripted.events) yield event as AgentEvent;
    for (const [path, content] of Object.entries(scripted.writes)) {
      const target = join(task.cwd, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    }

    if (scripted.calls.length) {
      if (!task.mcpSession || !task.mcp)
        throw new Error("fake provider: scripted MCP calls but the task has no MCP session");
      const session = await connectSession(task.mcp.sessionsDir, task.mcpSession);
      const server = createMcpServer(session);
      const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "fake-agent", version: "0" });
      await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
      try {
        for (const call of scripted.calls) {
          if (signal.aborted) break;
          yield { type: "tool", name: `mcp__${MCP_SERVER_NAME}__${call.tool}` };
          const result = await client.callTool({ name: call.tool, arguments: call.args });
          const text = (result.content as { text?: string }[])[0]?.text ?? "";
          yield { type: "progress", text: `${call.tool}: ${text.split("\n")[0]}` };
        }
      } finally {
        await client.close();
        session.close();
      }
    }

    const message = scripted.message;
    if (message !== undefined) yield { type: "message", text: message };
    yield {
      type: "usage",
      inputTokens: task.prompt.length >> 2,
      outputTokens: (message?.length ?? 0) >> 2,
    };
    if (signal.aborted) {
      yield { type: "done", exitCode: 130 };
      return;
    }
    yield { type: "done", exitCode: scripted.exitCode };
  }

  return {
    type: "fake" as const,
    capabilities: {
      mcp: true,
      jsonSchemaOutput: true,
      readOnlyMode: true,
      writeMode: true,
      models: ["fake-small", "fake-large"],
    },
    calls,
    profile,
    detect: async () => ({
      installed: true,
      version: script.version,
      loggedIn: script.loggedIn,
      path: "fake",
    }),
    run,
  };
};

export type FakeAdapter = ReturnType<typeof createFakeAdapter>;

export const createFakeAdapterFromFile = (
  path: string,
  profile: Pick<ProviderProfile, "model">,
): FakeAdapter => {
  const script = existsSync(path)
    ? FakeScript.parse(JSON.parse(readFileSync(path, "utf8")))
    : FakeScript.parse({ loggedIn: false });
  return createFakeAdapter(script, profile);
};

const instances = new Map<string, FakeAdapter>();

export const fakeFactory: AdapterFactory = {
  type: "fake",
  label: "Fake (tests)",
  defaultCommand: "fake",
  defaultName: "fake",
  loginHint: "write a fake script",
  models: ["fake-small", "fake-large"],
  efforts: ["low", "high"],
  hidden: true,
  create(profile: ProviderProfile, env: AdapterEnv) {
    const path = env.env.ARCH_FAKE_SCRIPT ?? profile.command;
    let inst = instances.get(path);
    if (!inst) {
      inst = createFakeAdapterFromFile(path, profile);
      instances.set(path, inst);
    }
    return inst;
  },
};

export function resetFakes(): void {
  instances.clear();
}
