import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { Spec } from "@arch/schema";
import { loadSpec } from "../load/load-spec.ts";
import { formatSpecIssue } from "../spec-result.ts";
import {
  type SpecSourceUpdate,
  regenerateSpecSource,
  updateSpecSource,
} from "./update-spec-source.ts";

const NEXT_FILE = ".spec.next.js";

const loadsAs = async (path: string, expected: Spec): Promise<boolean> => {
  const loaded = await loadSpec(path);
  return loaded.ok && isDeepStrictEqual(loaded.spec, expected);
};

/**
 * Writes `after` to the spec file, editing the source in place when it can. Each candidate is written
 * next to the spec, loaded the way arch loads specs and compared with `after` before it replaces the file.
 */
export const writeSpecFile = async (
  specPath: string,
  before: Spec,
  after: Spec,
): Promise<SpecSourceUpdate> => {
  const next = join(dirname(specPath), NEXT_FILE);
  try {
    for (const update of [
      updateSpecSource(readFileSync(specPath, "utf8"), before, after),
      regenerateSpecSource(after),
    ]) {
      writeFileSync(next, update.source);
      if (!(await loadsAs(next, after))) continue;
      renameSync(next, specPath);
      return update;
    }
    const loaded = await loadSpec(next);
    throw new Error(
      `arch could not write a spec that loads back: ${loaded.ok ? "it loads as a different spec" : loaded.issues.map(formatSpecIssue).join("; ")}`,
    );
  } finally {
    rmSync(next, { force: true });
  }
};
