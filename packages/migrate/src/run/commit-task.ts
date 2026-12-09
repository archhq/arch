import { join } from "node:path";
import { writeFacts } from "@arch/facts";
import type { Facts } from "@arch/schema";
import { mustGit } from "../git/git.ts";

export type CommitTaskInput = {
  worktree: string;
  migrationId: string;
  key: string;
  title: string;
  /** The facts after the task, kept in the same commit so every commit is a state arch can check. */
  facts: Facts;
  env?: NodeJS.ProcessEnv;
};

export const taskCommitMessage = (input: Pick<CommitTaskInput, "migrationId" | "key" | "title">) =>
  `refactor(arch): ${input.title.replaceAll(/\s+/g, " ").trim()}\n\nArch-Task: ${input.migrationId}/${input.key}`;

/** One commit per task. A task that changed nothing still gets one, so resuming knows where it stopped. */
export const commitTask = (input: CommitTaskInput): string => {
  writeFacts(join(input.worktree, "arch", "facts.json"), input.facts);
  mustGit(input.worktree, ["add", "-A"], input.env);
  mustGit(
    input.worktree,
    ["commit", "-q", "--allow-empty", "-m", taskCommitMessage(input)],
    input.env,
  );
  return mustGit(input.worktree, ["rev-parse", "HEAD"], input.env);
};
