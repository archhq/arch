import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runExportCommand } from "@/app/runners/export/run-export.ts";

export const exportCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "export",
      description: "Write the module graph and the flows as Mermaid or D2 diagrams, without AI",
    },
    args: {
      format: { type: "positional", required: false, description: "mermaid or d2" },
      out: { type: "string", description: "Folder to write to (default arch/diagrams)" },
      stdout: { type: "boolean", description: "Print the diagrams instead of writing files" },
      diff: {
        type: "string",
        description:
          "Mark the modules and dependencies changed since this git revision (default HEAD)",
      },
    },
    run: async ({ args }) => {
      process.exitCode = await runExportCommand(ctx, {
        ...(args.format === undefined ? {} : { format: args.format }),
        ...(args.out === undefined ? {} : { out: args.out }),
        ...(args.stdout ? { stdout: true } : {}),
        ...(typeof args.diff === "string" ? { diff: args.diff } : {}),
      });
    },
  });
