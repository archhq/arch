import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runMigrateCommand } from "@/app/runners/migrate/run-migrate.ts";

export const migrateCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "migrate",
      description:
        "Change the code task by task in a worktree on a branch of its own, checking each task; the branch is yours to merge",
    },
    args: {
      resume: {
        type: "string",
        description: "Go on with a migration that stopped (the latest, or the id given)",
      },
      json: { type: "boolean", description: "Print the final report as JSON" },
    },
    run: async ({ args }) => {
      process.exitCode = await runMigrateCommand(ctx, {
        ...(args.resume === undefined ? {} : { resume: args.resume === "" ? true : args.resume }),
        ...(args.json ? { json: true } : {}),
      });
    },
  });
