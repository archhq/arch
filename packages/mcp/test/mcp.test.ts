import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discordPokerSpec } from "@arch/testkit";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type ToolHandlers,
  type ToolSession,
  SessionNotFoundError,
  connectSession,
  createMcpServer,
  createSpecHandlers,
  readSessionFile,
  startSessionHost,
} from "../src/index.ts";

let dir: string;
let specPath: string;

const writeSpec = (source: string) => {
  mkdirSync(join(dir, "arch"), { recursive: true });
  writeFileSync(specPath, source);
};

beforeEach(() => {
  dir = realpathSync.native(mkdtempSync(join(tmpdir(), "arch-mcp-")));
  specPath = join(dir, "arch", "spec.js");
  writeSpec(`export default ${JSON.stringify(discordPokerSpec)};\n`);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const textOf = (result: unknown) => (result as { content: { text: string }[] }).content[0]!.text;

const connectClient = async (session: ToolSession) => {
  const server = createMcpServer(session);
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
};

const localSession = (handlers: ToolHandlers): ToolSession => ({
  tools: Object.keys(handlers) as ToolSession["tools"] extends readonly (infer N)[] ? N[] : never,
  call: async (name, input) => handlers[name]!(input as never),
});

describe("arch MCP server", () => {
  it("lists get_spec as a read-only tool with an object schema", async () => {
    const client = await connectClient(localSession(createSpecHandlers(specPath)));

    const { tools } = await client.listTools();

    expect(tools.map((tool) => tool.name)).toEqual(["get_spec"]);
    expect(tools[0]).toMatchObject({
      inputSchema: { type: "object" },
      annotations: { readOnlyHint: true },
    });
    expect(tools[0]?.inputSchema).not.toHaveProperty("$schema");
  });

  it("returns the spec as JSON", async () => {
    const client = await connectClient(localSession(createSpecHandlers(specPath)));

    const reply = await client.callTool({ name: "get_spec", arguments: {} });

    expect(reply.isError).toBeFalsy();
    expect(JSON.parse(textOf(reply))).toMatchObject(discordPokerSpec);
  });

  it("tells the agent when the spec is invalid", async () => {
    writeSpec('export default { layers: "nope" };\n');
    const client = await connectClient(localSession(createSpecHandlers(specPath)));

    const reply = await client.callTool({ name: "get_spec", arguments: {} });

    expect(reply.isError).toBe(true);
    expect(textOf(reply)).toMatch(/^The spec is invalid\. Report it to the user/);
  });

  it("rejects input the schema does not allow", async () => {
    const client = await connectClient(localSession(createSpecHandlers(specPath)));

    const reply = await client.callTool({ name: "get_spec", arguments: { extra: 1 } });

    expect(reply.isError).toBe(true);
    expect(textOf(reply)).toMatch(
      /get_spec input rejected\. Fix these fields and call get_spec again/,
    );
  });

  it("reports unknown tools and session failures", async () => {
    const failing: ToolSession = {
      tools: ["get_spec"],
      call: async () => {
        throw new Error("boom");
      },
    };
    const client = await connectClient(failing);

    expect(textOf(await client.callTool({ name: "write_file", arguments: {} }))).toBe(
      "Unknown tool write_file. Tools: get_spec",
    );
    expect(textOf(await client.callTool({ name: "get_spec" }))).toBe("arch error: boom");
  });

  it("does not offer a tool the session does not serve", async () => {
    const client = await connectClient({ tools: [], call: async () => ({ text: "" }) });

    expect((await client.listTools()).tools).toEqual([]);
    expect((await client.callTool({ name: "get_spec", arguments: {} })).isError).toBe(true);
  });
});

describe("session host", () => {
  it("forwards calls from a connected client", async () => {
    const host = await startSessionHost({ handlers: createSpecHandlers(specPath), dir });
    const remote = await connectSession(dir, host.sessionId);

    const reply = await remote.call("get_spec", {});

    expect(remote.tools).toEqual(["get_spec"]);
    expect(JSON.parse(reply.text)).toMatchObject(discordPokerSpec);
    remote.close();
    await host.close();
    expect(() => readSessionFile(dir, host.sessionId)).toThrow(SessionNotFoundError);
    await expect(connectSession(dir, host.sessionId)).rejects.toThrow(/no active session/);
  });

  it("validates input on the host and surfaces handler errors", async () => {
    const host = await startSessionHost({
      handlers: {
        get_spec: async () => {
          throw new Error("disk gone");
        },
      },
      dir,
    });
    const remote = await connectSession(dir, host.sessionId);

    expect((await remote.call("get_spec", { extra: 1 })).isError).toBe(true);
    await expect(remote.call("get_spec", {})).rejects.toThrow("disk gone");
    remote.close();
    await host.close();
  });

  it("keeps sessions isolated", async () => {
    const hostA = await startSessionHost({
      handlers: { get_spec: async () => ({ text: "a" }) },
      dir,
      sessionId: "aaaa1111",
    });
    const hostB = await startSessionHost({
      handlers: { get_spec: async () => ({ text: "b" }) },
      dir,
      sessionId: "bbbb2222",
    });
    const toB = await connectSession(dir, "bbbb2222");

    expect((await toB.call("get_spec", {})).text).toBe("b");
    toB.close();
    await hostA.close();
    await hostB.close();
  });

  it("rejects a wrong token, a tool it does not serve and garbage, and fails pending calls on close", async () => {
    let release: () => void = () => {};
    const host = await startSessionHost({
      handlers: {
        get_spec: () => new Promise((resolve) => (release = () => resolve({ text: "" }))),
      },
      dir,
    });
    const file = readSessionFile(dir, host.sessionId);
    const ask = (message: string) =>
      new Promise<string>((resolve) => {
        const socket = createConnection(file.socket, () => socket.write(`${message}\n`));
        socket.setEncoding("utf8");
        socket.on("data", (data: string) => {
          resolve(data.trim());
          socket.destroy();
        });
        socket.on("close", () => resolve("closed"));
      });

    expect(
      JSON.parse(await ask(JSON.stringify({ id: 1, token: "nope", tool: "get_spec", input: {} }))),
    ).toEqual({
      id: 1,
      error: "invalid session token",
    });
    expect(
      JSON.parse(
        await ask(JSON.stringify({ id: 2, token: file.token, tool: "constructor", input: {} })),
      ).error,
    ).toBe("unknown tool constructor");
    expect(await ask("not json")).toBe("closed");

    const remote = await connectSession(dir, host.sessionId);
    const pending = remote.call("get_spec", {});
    await new Promise((resolve) => setTimeout(resolve, 20));
    await host.close();
    await expect(pending).rejects.toThrow(/session closed/);
    release();
  });

  it("fails calls when the host sends something unreadable", async () => {
    const { createServer } = await import("node:net");
    const socketPath = join(dir, process.platform === "win32" ? "x" : "fake.sock");
    const pipe = process.platform === "win32" ? "\\\\.\\pipe\\arch-fake-test" : socketPath;
    const server = createServer((socket) => {
      socket.on("data", () => socket.write("garbage\n"));
    });
    await new Promise<void>((resolve) => server.listen(pipe, () => resolve()));
    mkdirSync(join(dir, "sessions"), { recursive: true });
    writeFileSync(
      join(dir, "sessions", "fake.json"),
      JSON.stringify({ socket: pipe, token: "t", pid: 1, tools: ["get_spec"] }),
    );
    const remote = await connectSession(join(dir, "sessions"), "fake");

    await expect(remote.call("get_spec", {})).rejects.toThrow(/could not be read/);
    remote.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});

describe("session edge cases", () => {
  it("refuses a known tool the host does not serve", async () => {
    const host = await startSessionHost({ handlers: {}, dir });
    const remote = await connectSession(dir, host.sessionId);

    expect(remote.tools).toEqual([]);
    await expect(remote.call("get_spec", {})).rejects.toThrow("unknown tool get_spec");
    remote.close();
    await host.close();
  });

  it("fails a call when the host answers with neither a reply nor an error", async () => {
    const { createServer } = await import("node:net");
    const pipe =
      process.platform === "win32" ? "\\\\.\\pipe\\arch-empty-test" : join(dir, "empty.sock");
    const server = createServer((socket) => {
      socket.on("data", () => socket.write(`${JSON.stringify({ id: 1 })}\n`));
    });
    await new Promise<void>((resolve) => server.listen(pipe, () => resolve()));
    mkdirSync(join(dir, "sessions"), { recursive: true });
    writeFileSync(
      join(dir, "sessions", "empty.json"),
      JSON.stringify({ socket: pipe, token: "t", pid: 1, tools: ["get_spec"] }),
    );
    const remote = await connectSession(join(dir, "sessions"), "empty");

    await expect(remote.call("get_spec", {})).rejects.toThrow(/empty answer/);
    remote.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});

describe("stdio entry", () => {
  it("serves MCP on stdio and forwards to the hosting process", async () => {
    const host = await startSessionHost({ handlers: createSpecHandlers(specPath), dir });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [join(import.meta.dirname, "stdio-entry.ts"), dir, host.sessionId],
      stderr: "pipe",
    });
    const client = new Client({ name: "agent", version: "1" });
    try {
      await client.connect(transport);
      const reply = await client.callTool({ name: "get_spec", arguments: {} });
      expect(JSON.parse(textOf(reply))).toMatchObject(discordPokerSpec);
    } finally {
      await client.close();
      await host.close();
    }
  }, 20_000);
});
