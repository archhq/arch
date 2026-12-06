import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  type CallToolResult,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { ToolReply } from "../tools/define-tool.ts";
import { rejectInput } from "../tools/reject-input.ts";
import { TOOLS, type ToolName, type ToolSession, isToolName } from "../tools/registry.ts";

export const MCP_SERVER_NAME = "arch";

type ToolListing = {
  name: string;
  description: string;
  inputSchema: { type: "object" } & Record<string, unknown>;
  annotations: { readOnlyHint: boolean };
};

const listing = (name: ToolName): ToolListing => {
  const tool = TOOLS[name];
  const { $schema: _schema, ...schema } = z.toJSONSchema(tool.input, {
    io: "input",
    unrepresentable: "any",
  });
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: { ...schema, type: "object" },
    annotations: { readOnlyHint: tool.isReadOnly },
  };
};

const toResult = (reply: ToolReply): CallToolResult => ({
  content: [{ type: "text", text: reply.text }],
  ...(reply.isError ? { isError: true } : {}),
});

const failure = (text: string): CallToolResult => toResult({ text, isError: true });

export function createMcpServer(
  session: ToolSession,
  info = { name: MCP_SERVER_NAME, version: "0.1.0" },
): Server {
  const server = new Server(info, { capabilities: { tools: {} } });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: session.tools.map(listing),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
    const name = request.params.name;
    if (!isToolName(name) || !session.tools.includes(name)) {
      return failure(`Unknown tool ${name}. Tools: ${session.tools.join(", ")}`);
    }
    const parsed = TOOLS[name].input.safeParse(request.params.arguments ?? {});
    if (!parsed.success) return toResult(rejectInput(name, parsed.error));
    try {
      return toResult(await session.call(name, parsed.data));
    } catch (error) {
      return failure(`arch error: ${(error as Error).message}`);
    }
  });

  return server;
}
