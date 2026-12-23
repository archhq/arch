import { type ChildProcess, spawn } from "node:child_process";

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

const IS_WINDOWS = process.platform === "win32";

/** Stops the shell and everything it started: stopping the shell alone leaves the real command running. */
const killTree = (child: ChildProcess, signal: "SIGTERM" | "SIGKILL"): void => {
  if (child.pid === undefined) return;
  if (IS_WINDOWS) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    }).on("error", () => child.kill());
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch {
    // the whole group has already exited
  }
};

export const runShellCommand: RunCommand = (command, { cwd, timeoutMs, signal }) =>
  new Promise((resolve) => {
    const child = spawn(command, {
      cwd,
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
      // a process group of its own, so that killTree can reach all of it
      detached: !IS_WINDOWS,
      windowsHide: true,
    });
    let output = "";
    let timedOut = false;
    let forceKill: NodeJS.Timeout | undefined;
    const collect = (chunk: Buffer) => {
      output = (output + chunk.toString("utf8")).slice(-MAX_OUTPUT_CHARS);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    const stop = () => {
      killTree(child, "SIGTERM");
      forceKill ??= setTimeout(() => killTree(child, "SIGKILL"), KILL_GRACE_MS);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);
    if (signal?.aborted) stop();
    else signal?.addEventListener("abort", stop, { once: true });
    const finish = (exitCode: number | null) => {
      clearTimeout(timer);
      clearTimeout(forceKill);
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
