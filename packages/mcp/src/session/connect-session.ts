import { readFileSync } from "node:fs";
import { type Socket, createConnection } from "node:net";
import type { ToolReply } from "../tools/define-tool.ts";
import { type ToolName, type ToolSession, isToolName } from "../tools/registry.ts";
import { readLines } from "./read-lines.ts";
import { sessionFilePath } from "./session-paths.ts";
import { CallResponse, type CallRequest, SessionFile, parseMessage } from "./session-protocol.ts";

export class SessionNotFoundError extends Error {
  override name = "SessionNotFoundError";
}

type Pending = { resolve: (reply: ToolReply) => void; reject: (error: Error) => void };

export type ConnectedSession = ToolSession & { close(): void };

export function readSessionFile(dir: string, sessionId: string): SessionFile {
  try {
    return SessionFile.parse(JSON.parse(readFileSync(sessionFilePath(dir, sessionId), "utf8")));
  } catch {
    throw new SessionNotFoundError(`arch: no active session ${sessionId}`);
  }
}

const openSocket = (path: string): Promise<Socket> =>
  new Promise((resolve, reject) => {
    const socket = createConnection(path, () => resolve(socket));
    socket.once("error", reject);
  });

export async function connectSession(dir: string, sessionId: string): Promise<ConnectedSession> {
  const file = readSessionFile(dir, sessionId);
  const socket = await openSocket(file.socket);
  const pending = new Map<number, Pending>();
  let nextId = 1;

  const failAll = (message: string) => {
    for (const call of pending.values()) call.reject(new Error(message));
    pending.clear();
  };

  readLines(socket, (line) => {
    const response = parseMessage(CallResponse, line);
    if (!response) {
      failAll("arch: the session host sent an answer that could not be read");
      socket.destroy();
      return;
    }
    const call = pending.get(response.id);
    if (!call) return;
    pending.delete(response.id);
    if (response.error !== undefined) call.reject(new Error(response.error));
    else if (response.reply) call.resolve(response.reply);
    else call.reject(new Error("arch: the session host sent an empty answer"));
  });
  socket.on("close", () => failAll("arch: session closed"));

  const call = (name: ToolName, input: unknown) =>
    new Promise<ToolReply>((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      const request: CallRequest = { id, token: file.token, tool: name, input };
      socket.write(`${JSON.stringify(request)}\n`);
    });

  return { tools: file.tools.filter(isToolName), call, close: () => socket.destroy() };
}
