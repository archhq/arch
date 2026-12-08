import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runViewCommand } from "@/app/runners/view/run-view.ts";

export const viewCommand = (ctx: CliContext) =>
  defineCommand({
    meta: { name: "view", description: "Show the architecture as a graph and flows, without AI" },
    args: {
      flow: { type: "string", description: "Open the flows screen at this flow" },
    },
    run: async ({ args }) => {
      process.exitCode = await runViewCommand(
        ctx,
        args.flow === undefined ? {} : { flow: args.flow },
      );
    },
  });
