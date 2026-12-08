import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runCheckCommand } from "@/app/runners/check/run-check.ts";

export const checkCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "check",
      description:
        "Check the spec, the freshness of arch/facts.json and every rule, without AI. Exit 0 clean, 1 violations, 2 invalid spec or stale facts, 3 internal error",
    },
    args: {
      json: { type: "boolean", description: "Print the report as JSON" },
      format: {
        type: "string",
        description: "text (default), json or github (annotations for GitHub Actions)",
      },
    },
    run: async ({ args }) => {
      process.exitCode = await runCheckCommand(ctx, args);
    },
  });
