import type { Socket } from "node:net";

export const readLines = (socket: Socket, onLine: (line: string) => void): void => {
  let buffer = "";
  socket.setEncoding("utf8");
  socket.on("data", (chunk: string) => {
    buffer += chunk;
    let end = buffer.indexOf("\n");
    while (end >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      if (line.trim()) onLine(line);
      end = buffer.indexOf("\n");
    }
  });
};
