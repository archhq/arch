import { tmpdir } from "node:os";
import { join } from "node:path";

const SOCKET_ID_LENGTH = 12;

export const sessionFilePath = (dir: string, sessionId: string): string =>
  join(dir, `${sessionId}.json`);

export const socketPathFor = (sessionId: string): string =>
  process.platform === "win32"
    ? `\\\\.\\pipe\\arch-${sessionId}`
    : join(tmpdir(), `arch-${sessionId.slice(0, SOCKET_ID_LENGTH)}.sock`);
