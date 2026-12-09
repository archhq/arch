import { spawn } from "node:child_process";

export type CommandResult = {
  /** null when the command was stopped before it exited. */
  exitCode: number | null;
  /** stdout and stderr together, in the order they came. */
  output: string;
  timedOut: boolean;
};

export type CommandOptions = { cwd: string; timeoutMs: number; signal?: AbortSignal };

/** How a command is run: the real one starts a shell, tests give their own. */
export type RunCommand = (command: string, options: CommandOptions) => Promise<CommandResult>;

const MAX_OUTPUT_CHARS = 1_000_000;
const KILL_GRACE_MS = 2000;

export const runShellCommand: RunCommand = (command, { cwd, timeoutMs, signal }) =>
  new Promise((resolve) => {
    const child = spawn(command, { cwd, shell: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let timedOut = false;
    const collect = (chunk: Buffer) => {
      output = (output + chunk.toString("utf8")).slice(-MAX_OUTPUT_CHARS);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    const stop = () => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), KILL_GRACE_MS).unref();
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);
    signal?.addEventListener("abort", stop, { once: true });
    const finish = (exitCode: number | null) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      resolve({ exitCode, output, timedOut });
    };
    child.on("error", (error) => {
      output += `${error.message}\n`;
      finish(null);
    });
    child.on("close", (code) => finish(code));
  });

/** The last lines of a command's output, which is where its failure is. */
export const outputTail = (output: string, lines = 60): string => {
  const all = output.trimEnd().split("\n");
  return all.length <= lines ? all.join("\n") : `…\n${all.slice(-lines).join("\n")}`;
};
