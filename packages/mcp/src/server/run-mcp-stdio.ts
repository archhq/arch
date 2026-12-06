import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { connectSession } from "../session/connect-session.ts";
import { MCP_SERVER_NAME, createMcpServer } from "./create-mcp-server.ts";

export async function runMcpStdio(
  sessionsDir: string,
  sessionId: string,
  version: string,
): Promise<void> {
  const session = await connectSession(sessionsDir, sessionId);
  const server = createMcpServer(session, { name: MCP_SERVER_NAME, version });
  const transport = new StdioServerTransport();
  transport.onclose = () => session.close();
  await server.connect(transport);
}
