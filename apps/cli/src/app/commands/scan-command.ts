import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runScanCommand } from "@/app/runners/scan/run-scan.ts";

export const scanCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "scan",
      description:
        "Ask the scan agent for the dependencies of every file and write arch/facts.json",
    },
    args: {
      json: { type: "boolean", description: "Print the scan report as JSON" },
    },
    run: async ({ args }) => {
      process.exitCode = await runScanCommand(ctx, args);
    },
  });
