import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runInitCommand } from "@/app/runners/init/run-init.ts";

export const initCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "init",
      description:
        "Scan the repository, let the edit agent draft arch/spec.js, review it and write it",
    },
    args: {
      yes: {
        type: "boolean",
        alias: "y",
        description: "Write the draft without the review screen",
      },
      force: { type: "boolean", description: "Draft a new spec even if arch/spec.js exists" },
    },
    run: async ({ args }) => {
      process.exitCode = await runInitCommand(ctx, args);
    },
  });
