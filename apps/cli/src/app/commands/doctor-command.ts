import { defineCommand } from "citty";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { runDoctorCommand } from "@/app/runners/doctor/run-doctor.ts";

export const doctorCommand = (ctx: CliContext) =>
  defineCommand({
    meta: {
      name: "doctor",
      description:
        "Check what could keep arch from working here: Node, git, the arch command on PATH, providers, .arch ignored, spec and facts",
    },
    run: async () => {
      process.exitCode = await runDoctorCommand(ctx);
    },
  });
