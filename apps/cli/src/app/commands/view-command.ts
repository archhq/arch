import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runViewCommand } from "@/app/runners/view/run-view.ts";

export const viewCommand = (ctx: CliContext) =>
  defineCommand({
    meta: { name: "view", description: "Show the architecture as a graph, without AI" },
    args: {},
    run: async () => {
      process.exitCode = await runViewCommand(ctx, {});
    },
  });
