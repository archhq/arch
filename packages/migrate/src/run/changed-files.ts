import { mustGit } from "../git/git.ts";

/** Every file that differs from the last commit, new files included; a rename counts both names. */
export const changedFiles = (cwd: string, env?: NodeJS.ProcessEnv): string[] => {
  const tokens = mustGit(cwd, ["status", "--porcelain=v1", "-z", "-uall"], env)
    .split("\0")
    .filter((token) => token !== "");
  const files = new Set<string>();
  for (let index = 0; index < tokens.length; index++) {
    const entry = tokens[index]!;
    files.add(entry.slice(3));
    if (/[RC]/.test(entry.slice(0, 2))) {
      index++;
      const origin = tokens[index];
      if (origin) files.add(origin);
    }
  }
  return [...files].sort();
};

/** Drops everything the agent changed since the last commit. */
export const discardChanges = (cwd: string, env?: NodeJS.ProcessEnv): void => {
  mustGit(cwd, ["reset", "-q", "--hard", "HEAD"], env);
  mustGit(cwd, ["clean", "-q", "-fd"], env);
};
