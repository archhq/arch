import { runMcpStdio } from "@arch/mcp";
import { sessionsPath } from "@arch/store";
import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";

export const mcpCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "mcp",
      description: "Run the arch MCP server for one agent session (started by the agent CLI)",
    },
    args: {
      session: { type: "string", required: true, description: "Session id" },
      "sessions-dir": { type: "string", description: "Folder holding session files (set by arch)" },
    },
    run: async ({ args }) => {
      await runMcpStdio(args["sessions-dir"] ?? sessionsPath(ctx.paths), args.session, ctx.version);
    },
  });
