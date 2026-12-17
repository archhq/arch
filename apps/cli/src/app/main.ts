import { withOptionalValues } from "@/shared/lib/optional-values.ts";
import { type CommandDef, defineCommand, renderUsage, runCommand } from "citty";
import pkg from "../../package.json" with { type: "json" };
import { checkCommand } from "@/app/commands/check-command.ts";
import { doctorCommand } from "@/app/commands/doctor-command.ts";
import { editCommand } from "@/app/commands/edit-command.ts";
import { exportCommand } from "@/app/commands/export-command.ts";
import { initCommand } from "@/app/commands/init-command.ts";
import { mcpCommand } from "@/app/commands/mcp-command.ts";
import { migrateCommand } from "@/app/commands/migrate-command.ts";
import { planCommand } from "@/app/commands/plan-command.ts";
import { providersCommand } from "@/app/commands/providers-command.ts";
import { scanCommand } from "@/app/commands/scan-command.ts";
import { viewCommand } from "@/app/commands/view-command.ts";
import type { CliContext } from "@/shared/lib/cli-context.ts";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { runHome } from "@/app/runners/home/run-home.ts";
import { PromptCancelled } from "@/shared/lib/prompter.ts";
import { colors } from "@/shared/lib/colors.ts";

export const VERSION = pkg.version;

export function createMain(ctx: CliContext): CommandDef {
  return defineCommand({
    meta: { name: "arch", version: VERSION, description: pkg.description },
    subCommands: {
      init: initCommand(ctx),
      scan: scanCommand(ctx),
      check: checkCommand(ctx),
      view: viewCommand(ctx),
      edit: editCommand(ctx),
      plan: planCommand(ctx),
      migrate: migrateCommand(ctx),
      export: exportCommand(ctx),
      doctor: doctorCommand(ctx),
      providers: providersCommand(ctx),
      mcp: mcpCommand(ctx),
    },
  });
}

export async function runCli(argv: string[], ctx: CliContext): Promise<number> {
  const main = createMain(ctx);
  const c = colors(ctx.color);
  if ((argv.length === 0 && !ctx.interactive) || argv[0] === "--help" || argv[0] === "-h") {
    ctx.out(`${await renderUsage(main)}\n`);
    return EXIT.ok;
  }
  if (argv[0] === "--version" || argv[0] === "-v") {
    ctx.out(`${VERSION}\n`);
    return EXIT.ok;
  }
  if (argv.includes("--help") || argv.includes("-h")) {
    let cmd: CommandDef = main;
    let parent: CommandDef | undefined;
    for (const a of argv.filter((x) => !x.startsWith("-"))) {
      const subs = (
        typeof cmd.subCommands === "function" ? await cmd.subCommands() : await cmd.subCommands
      ) as Record<string, CommandDef> | undefined;
      if (!subs?.[a]) break;
      parent = cmd;
      cmd = subs[a];
    }
    ctx.out(`${await renderUsage(cmd, parent)}\n`);
    return EXIT.ok;
  }
  const previous = process.exitCode;
  process.exitCode = undefined;
  try {
    if (argv.length === 0) return await runHome(ctx);
    await runCommand(main, { rawArgs: withOptionalValues(argv) });
    return typeof process.exitCode === "number" ? process.exitCode : EXIT.ok;
  } catch (err) {
    if (err instanceof PromptCancelled) {
      ctx.err("Cancelled.\n");
      return EXIT.cancelled;
    }
    if (err instanceof CliError) {
      ctx.err(`${c.red(err.message)}\n${err.hint ? `${err.hint}\n` : ""}`);
      return err.exitCode;
    }
    const e = err as Error & { code?: string };
    if (e.name === "CLIError" || e.code === "E_UNKNOWN_COMMAND" || e.code === "EARG") {
      ctx.err(`${c.red(e.message)}\nRun arch --help for usage.\n`);
      return EXIT.usage;
    }
    ctx.err(`${c.red(e.message)}\n`);
    if (ctx.env.ARCH_DEBUG) ctx.err(`${e.stack}\n`);
    return EXIT.error;
  } finally {
    process.exitCode = previous;
  }
}
