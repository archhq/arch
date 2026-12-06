import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { type Server, type Socket, createServer } from "node:net";
import type { ToolReply } from "../tools/define-tool.ts";
import { TOOLS, type ToolHandlers, isToolName } from "../tools/registry.ts";
import { rejectInput } from "../tools/reject-input.ts";
import { readLines } from "./read-lines.ts";
import { sessionFilePath, socketPathFor } from "./session-paths.ts";
import {
  type CallResponse,
  CallRequest,
  type SessionFile,
  parseMessage,
} from "./session-protocol.ts";

const SESSION_FILE_MODE = 0o600;
const TOKEN_BYTES = 16;
const SESSION_ID_BYTES = 8;

export type SessionHost = {
  sessionId: string;
  socketPath: string;
  close(): Promise<void>;
};

type HostOptions = { handlers: ToolHandlers; dir: string; sessionId?: string };

const answer = async (
  handlers: ToolHandlers,
  tool: string,
  input: unknown,
): Promise<Pick<CallResponse, "reply" | "error">> => {
  const handler = isToolName(tool) ? handlers[tool] : undefined;
  if (!isToolName(tool) || !handler) return { error: `unknown tool ${tool}` };
  const validated = TOOLS[tool].input.safeParse(input);
  if (!validated.success) return { reply: rejectInput(tool, validated.error) };
  try {
    const run = handler as (value: unknown) => Promise<ToolReply>;
    return { reply: await run(validated.data) };
  } catch (error) {
    return { error: (error as Error).message };
  }
};

export async function startSessionHost(options: HostOptions): Promise<SessionHost> {
  const sessionId = options.sessionId ?? randomBytes(SESSION_ID_BYTES).toString("hex");
  const token = randomBytes(TOKEN_BYTES).toString("hex");
  const socketPath = socketPathFor(sessionId);
  if (process.platform !== "win32") rmSync(socketPath, { force: true });

  const sockets = new Set<Socket>();
  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => sockets.delete(socket));
    readLines(socket, async (line) => {
      const request = parseMessage(CallRequest, line);
      if (!request) {
        socket.end();
        return;
      }
      const send = (response: CallResponse) => socket.write(`${JSON.stringify(response)}\n`);
      if (request.token !== token) return send({ id: request.id, error: "invalid session token" });
      send({ id: request.id, ...(await answer(options.handlers, request.tool, request.input)) });
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(socketPath, () => resolve());
  });

  mkdirSync(options.dir, { recursive: true });
  const file: SessionFile = {
    socket: socketPath,
    token,
    pid: process.pid,
    tools: Object.keys(options.handlers).filter(isToolName),
  };
  writeFileSync(sessionFilePath(options.dir, sessionId), JSON.stringify(file), {
    mode: SESSION_FILE_MODE,
  });

  return {
    sessionId,
    socketPath,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      rmSync(sessionFilePath(options.dir, sessionId), { force: true });
      if (process.platform !== "win32") rmSync(socketPath, { force: true });
    },
  };
}
