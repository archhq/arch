import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runEditCommand } from "@/app/runners/edit/run-edit.ts";

export const editCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "edit",
      description:
        "Change the architecture with a prompt: the agent proposes a patch to arch/spec.js",
    },
    args: {
      prompt: { type: "positional", required: false, description: "What to change, in your words" },
      migrate: {
        type: "boolean",
        description:
          "With --yes: also plan and run the migration, without applying the spec to your working copy",
      },
      yes: { type: "boolean", description: "Apply the patch without review (outside a terminal)" },
    },
    run: async ({ args }) => {
      process.exitCode = await runEditCommand(ctx, {
        ...(args.prompt === undefined ? {} : { prompt: args.prompt }),
        ...(args.yes ? { yes: true } : {}),
        ...(args.migrate ? { migrate: true } : {}),
      });
    },
  });
