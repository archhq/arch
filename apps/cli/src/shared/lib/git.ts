import { spawnSync } from "node:child_process";

export type GitResult = { ok: true; stdout: string } | { ok: false; message: string };

/** Runs git in a folder and returns its trimmed output, or why it failed. */
export const git = (cwd: string, args: readonly string[]): GitResult => {
  const result = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8" });
  if (result.error) return { ok: false, message: `git is not available (${result.error.message})` };
  if (result.status !== 0) {
    return {
      ok: false,
      message: result.stderr.trim().split("\n")[0] || `git ${args[0]} failed with ${result.status}`,
    };
  }
  return { ok: true, stdout: result.stdout.trimEnd() };
};
