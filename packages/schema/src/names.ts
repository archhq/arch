import { z } from "zod";

export const NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_-]*$/;
export const IDENTIFIER_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
export const MAX_NAME_LENGTH = 64;
export const MAX_PATH_LENGTH = 300;

const isRepoRelative = (path: string): boolean =>
  !path.startsWith("/") &&
  !path.includes("\\") &&
  !/^[A-Za-z]:/.test(path) &&
  !path.split("/").includes("..");

export const Name = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(NAME_PATTERN, "use letters, digits, '_' or '-', starting with a letter");
export type Name = z.infer<typeof Name>;

export const Identifier = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(IDENTIFIER_PATTERN, "use a valid identifier");
export type Identifier = z.infer<typeof Identifier>;

export const RepoPath = z
  .string()
  .min(1)
  .max(MAX_PATH_LENGTH)
  .refine(isRepoRelative, "use a path relative to the repository, with '/' and no '..'");
export type RepoPath = z.infer<typeof RepoPath>;
