import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runScanCommand } from "@/app/runners/scan/run-scan.ts";

export const scanCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "scan",
      description:
        "Ask the scan agent for the dependencies of new and changed files and update arch/facts.json",
    },
    args: {
      all: { type: "boolean", description: "Scan every file, not only the changed ones" },
      json: { type: "boolean", description: "Print the scan report as JSON" },
    },
    run: async ({ args }) => {
      process.exitCode = await runScanCommand(ctx, args);
    },
  });
