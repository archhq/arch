import { spawnSync } from "node:child_process";

export type GitResult = { ok: true; stdout: string } | { ok: false; message: string };

const GIT_MAX_BUFFER = 64 * 1024 * 1024;

/** Runs git in a folder and returns its output without the trailing newline, or why it failed. */
export const git = (
  cwd: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): GitResult => {
  const result = spawnSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    env,
    maxBuffer: GIT_MAX_BUFFER,
  });
  if (result.error) return { ok: false, message: `git is not available (${result.error.message})` };
  if (result.status !== 0) {
    return {
      ok: false,
      message: result.stderr.trim().split("\n")[0] || `git ${args[0]} failed with ${result.status}`,
    };
  }
  return { ok: true, stdout: result.stdout.trimEnd() };
};

/** Like git, but a failure is an error: for steps the migration cannot go on without. */
export const mustGit = (
  cwd: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): string => {
  const result = git(cwd, args, env);
  if (!result.ok) throw new Error(`git ${args.join(" ")}: ${result.message}`);
  return result.stdout;
};
