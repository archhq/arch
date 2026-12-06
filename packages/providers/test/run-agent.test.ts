import type { AgentEvent, AgentTask } from "@arch/schema";
import { describe, expect, it } from "vitest";
import { runAgent } from "../src/index.ts";

const task: AgentTask = { kind: "scan", cwd: ".", systemPrompt: "", prompt: "x", timeoutMs: 1000 };
const signal = new AbortController().signal;

const agentOf = (events: AgentEvent[], fail?: Error) => ({
  async *run(): AsyncGenerator<AgentEvent> {
    for (const event of events) yield event;
    if (fail) throw fail;
  },
});

describe("runAgent", () => {
  it("collects the message, the session and the usage of a good run", async () => {
    const seen: string[] = [];

    const outcome = await runAgent(
      agentOf([
        { type: "session", id: "s1" },
        { type: "usage", partial: true, inputTokens: 5, outputTokens: 1 },
        { type: "message", text: "ok" },
        { type: "usage", inputTokens: 10, outputTokens: 2, cachedInputTokens: 4 },
        { type: "done", exitCode: 0 },
      ]),
      task,
      signal,
      (event) => seen.push(event.type),
    );

    expect(outcome).toEqual({
      ok: true,
      message: "ok",
      sessionId: "s1",
      exitCode: 0,
      errors: [],
      inputTokens: 10,
      outputTokens: 2,
      cachedInputTokens: 4,
    });
    expect(seen).toEqual(["session", "usage", "message", "usage", "done"]);
  });

  it("falls back to the running usage when no final usage arrives", async () => {
    const outcome = await runAgent(
      agentOf([
        { type: "usage", partial: true, inputTokens: 7 },
        { type: "done", exitCode: 0 },
      ]),
      task,
      signal,
    );

    expect(outcome).toMatchObject({ inputTokens: 7, outputTokens: 0, ok: true });
  });

  it("is not ok after an error event, a non-zero exit or a rate limit", async () => {
    const failed = await runAgent(
      agentOf([
        { type: "error", message: "boom" },
        { type: "done", exitCode: 0 },
      ]),
      task,
      signal,
    );
    const exited = await runAgent(agentOf([{ type: "done", exitCode: 3 }]), task, signal);
    const limited = await runAgent(
      agentOf([
        { type: "rate-limited", retryAfterMs: 500 },
        { type: "done", exitCode: 0 },
      ]),
      task,
      signal,
    );
    const limitedWithoutDelay = await runAgent(
      agentOf([{ type: "rate-limited" }, { type: "done", exitCode: 0 }]),
      task,
      signal,
    );

    expect([failed.ok, exited.ok, limited.ok]).toEqual([false, false, false]);
    expect(failed.errors).toEqual(["boom"]);
    expect(exited.exitCode).toBe(3);
    expect(limited.rateLimited).toEqual({ retryAfterMs: 500 });
    expect(limitedWithoutDelay.rateLimited).toEqual({});
  });

  it("turns a throwing adapter into an error and ignores events it does not track", async () => {
    const outcome = await runAgent(
      agentOf(
        [
          { type: "progress", text: "p" },
          { type: "tool", name: "t" },
        ],
        new Error("spawn failed"),
      ),
      task,
      signal,
    );

    expect(outcome).toMatchObject({ ok: false, exitCode: 1, errors: ["spawn failed"] });
  });
});
