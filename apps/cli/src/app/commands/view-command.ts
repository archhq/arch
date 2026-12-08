import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runViewCommand } from "@/app/runners/view/run-view.ts";

export const viewCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "view",
      description: "Show the architecture as a graph and flows, in the terminal or a browser",
    },
    args: {
      flow: { type: "string", description: "Open the flows screen at this flow" },
      html: {
        type: "boolean",
        description: "Serve the graph, flows and spec diff as one page on 127.0.0.1",
      },
      diff: {
        type: "string",
        description: "Show what changed in arch/spec.js since this git revision (default HEAD)",
      },
      open: {
        type: "boolean",
        default: true,
        description: "Open the page in a browser; --no-open only prints the URL",
      },
    },
    run: async ({ args }) => {
      process.exitCode = await runViewCommand(ctx, {
        ...(args.flow === undefined ? {} : { flow: args.flow }),
        ...(args.html ? { html: true } : {}),
        ...(typeof args.diff === "string" ? { diff: args.diff } : {}),
        open: args.open !== false,
      });
    },
  });
