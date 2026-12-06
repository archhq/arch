import { createDefaultRegistry } from "@arch/providers";
import { archPaths, sessionsPath } from "@arch/store";
import { createClackPrompter } from "@/shared/lib/prompter.ts";
import { type CliContext } from "@/shared/lib/cli-context.ts";

export function processContext(version: string): CliContext {
  const env = process.env;
  const paths = archPaths(env);
  const interactive =
    Boolean(process.stdout.isTTY && process.stdin.isTTY) &&
    env.CI !== "true" &&
    env.ARCH_NO_TTY !== "1";
  return {
    cwd: process.cwd(),
    env,
    paths,
    interactive,
    color: Boolean(process.stdout.isTTY) && env.NO_COLOR === undefined && env.FORCE_COLOR !== "0",
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
    prompter: createClackPrompter(),
    registry: createDefaultRegistry(),
    mcpCommand: {
      command: process.execPath,
      args: [process.argv[1]!, "mcp", "--sessions-dir", sessionsPath(paths)],
    },
    version,
    now: Date.now,
  };
}
