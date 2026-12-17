import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { mustGit } from "../git/git.ts";
import { type RunCommand, outputTail, runShellCommand } from "../exec/run-command.ts";

export const SETUP_TIMEOUT_MS = 10 * 60_000;
export const SPEC_COMMIT_MESSAGE = "chore(arch): move arch/spec.js to the new architecture";

export type CreateWorktreeInput = {
  /** The project's own checkout, which is never changed. */
  root: string;
  path: string;
  branch: string;
  baseSha: string;
  /** The spec.js the migration moves the code to. */
  stagedSpec: string;
  /** Commands that make the worktree ready to build and test, such as installing dependencies. */
  setup: readonly string[];
  env?: NodeJS.ProcessEnv;
  runCommand?: RunCommand;
  signal?: AbortSignal;
};

export type Worktree = { path: string; branch: string; baseSha: string; specCommit: string };

const copyIn = (root: string, path: string, file: string): boolean => {
  const from = join(root, file);
  if (!existsSync(from)) return false;
  mkdirSync(dirname(join(path, file)), { recursive: true });
  copyFileSync(from, join(path, file));
  return true;
};

/**
 * A branch of its own in a worktree under .arch: the first commit holds the new spec.js (and the facts the
 * plan was made from), so every later commit is one task. The checkout the user works in is not touched.
 */
export const createWorktree = async (input: CreateWorktreeInput): Promise<Worktree> => {
  const { root, path, branch, baseSha, env } = input;
  mustGit(root, ["worktree", "add", "-b", branch, path, baseSha], env);
  try {
    mkdirSync(join(path, "arch"), { recursive: true });
    copyFileSync(input.stagedSpec, join(path, "arch", "spec.js"));
    copyIn(root, path, "arch/facts.json");
    mustGit(path, ["add", "arch"], env);
    mustGit(path, ["commit", "-q", "--allow-empty", "-m", SPEC_COMMIT_MESSAGE], env);
    const specCommit = mustGit(path, ["rev-parse", "HEAD"], env);
    const run = input.runCommand ?? runShellCommand;
    for (const command of input.setup) {
      const result = await run(command, {
        cwd: path,
        timeoutMs: SETUP_TIMEOUT_MS,
        ...(input.signal ? { signal: input.signal } : {}),
      });
      if (result.exitCode !== 0) {
        throw new Error(
          `setup command "${command}" ${result.timedOut ? "timed out" : `failed with ${result.exitCode}`}:\n${outputTail(result.output)}`,
        );
      }
    }
    return { path, branch, baseSha, specCommit };
  } catch (error) {
    removeWorktree({ root, path, branch, deleteBranch: true, ...(env ? { env } : {}) });
    throw error;
  }
};

export type RemoveWorktreeInput = {
  root: string;
  path: string;
  branch: string;
  /** An aborted migration takes its branch with it; a finished one leaves it to be merged. */
  deleteBranch: boolean;
  env?: NodeJS.ProcessEnv;
};

export const removeWorktree = ({ root, path, branch, deleteBranch, env }: RemoveWorktreeInput) => {
  const removed = existsSync(path)
    ? (() => {
        try {
          mustGit(root, ["worktree", "remove", "--force", path], env);
          return true;
        } catch {
          return false;
        }
      })()
    : true;
  if (!removed) rmSync(path, { recursive: true, force: true });
  mustGit(root, ["worktree", "prune"], env);
  if (deleteBranch) {
    try {
      mustGit(root, ["branch", "-D", branch], env);
    } catch {
      // the branch was never created, or is already gone
    }
  }
};
