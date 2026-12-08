import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Spec } from "@arch/schema";
import { formatSpecIssue, loadSpec } from "@arch/spec";

export type SpecAtRef = { ok: true; spec: Spec } | { ok: false; reason: string };

const SPEC_AT = "./arch/spec.js";

export const specAtRef = async (root: string, ref: string): Promise<SpecAtRef> => {
  if (ref.startsWith("-")) return { ok: false, reason: `"${ref}" is not a git revision` };
  const shown = spawnSync("git", ["-C", root, "show", `${ref}:${SPEC_AT}`], { encoding: "utf8" });
  if (shown.error) return { ok: false, reason: `git is not available (${shown.error.message})` };
  if (shown.status !== 0) {
    return {
      ok: false,
      reason: shown.stderr.trim().split("\n")[0] || `git show failed with ${shown.status}`,
    };
  }
  const dir = mkdtempSync(join(tmpdir(), "arch-spec-at-ref-"));
  try {
    const path = join(dir, "spec.js");
    writeFileSync(path, shown.stdout);
    const loaded = await loadSpec(path);
    return loaded.ok
      ? { ok: true, spec: loaded.spec }
      : {
          ok: false,
          reason: `arch/spec.js at ${ref} is invalid: ${loaded.issues.map(formatSpecIssue).join("; ")}`,
        };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
