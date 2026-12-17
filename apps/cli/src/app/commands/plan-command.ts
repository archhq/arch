import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runPlanCommand } from "@/app/runners/plan/run-plan.ts";

export const planCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "plan",
      description:
        "Turn the change in arch/spec.js (against HEAD) into a plan of tasks for arch migrate",
    },
    args: {
      fix: {
        type: "boolean",
        description:
          "Also plan the violations the code already has, not only what the spec change adds",
      },
      print: {
        type: "boolean",
        description:
          "Print the prompts without running an agent: the task prompts of a stored plan, else the planning prompt",
      },
    },
    run: async ({ args }) => {
      process.exitCode = await runPlanCommand(ctx, {
        ...(args.print ? { print: true } : {}),
        ...(args.fix ? { fix: true } : {}),
      });
    },
  });
