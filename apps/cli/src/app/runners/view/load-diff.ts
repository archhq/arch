import { type ArchGraph, type DiffViews, buildGraph, diffViews } from "@arch/graph";
import type { Spec } from "@arch/schema";
import { CliError, EXIT } from "@/shared/lib/errors.ts";
import { specAtRef } from "./spec-at-ref.ts";

export const DEFAULT_DIFF_REF = "HEAD";

/** `--diff` alone (or empty) compares with HEAD. */
export const diffRef = (value: string | boolean | undefined): string =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : DEFAULT_DIFF_REF;

export const specGraph = (spec: Spec): ArchGraph => buildGraph({ spec });

/** The spec at `ref` against the spec in the working copy, both without facts: a diff of intent. */
export const loadSpecDiff = async (
  root: string,
  ref: string,
  current: Spec,
): Promise<DiffViews> => {
  const before = await specAtRef(root, ref);
  if (!before.ok) {
    throw new CliError(`arch: cannot compare with ${ref}`, {
      exitCode: EXIT.usage,
      hint: before.reason,
    });
  }
  return diffViews(specGraph(before.spec), specGraph(current));
};
