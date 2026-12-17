import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { git, removeWorktree } from "@arch/migrate";
import type { Migration } from "@arch/schema";

export type MergeOutcome = { ok: true; into: string } | { ok: false; message: string };

const GENERATED = ["arch/facts.json", "arch/spec.js"] as const;

/**
 * The migration branch carries newer copies of the files arch itself writes. Where the working copy has its own
 * uncommitted version, that one is kept under .arch/merge-backup and the branch's version wins.
 */
const stepAside = (root: string, migrationId: string): void => {
  for (const file of GENERATED) {
    const status = git(root, ["status", "--porcelain", "--", file]);
    if (!status.ok || status.stdout === "") continue;
    const backup = join(root, ".arch", "merge-backup", migrationId, file);
    mkdirSync(dirname(backup), { recursive: true });
    copyFileSync(join(root, file), backup);
    if (status.stdout.startsWith("??")) rmSync(join(root, file), { force: true });
    else git(root, ["checkout", "--", file]);
  }
};

/** Brings a finished migration's branch into the branch the person is on, when that is a plain fast-forward. */
export const mergeMigration = (root: string, migration: Migration): MergeOutcome => {
  const current = git(root, ["rev-parse", "--abbrev-ref", "HEAD"]);
  stepAside(root, migration.id ?? migration.branch.replaceAll("/", "-"));
  const merged = git(root, ["merge", "--ff-only", migration.branch]);
  if (!merged.ok) return { ok: false, message: merged.message };
  removeWorktree({
    root,
    path: migration.worktreePath,
    branch: migration.branch,
    deleteBranch: true,
  });
  return { ok: true, into: current.ok ? current.stdout : "the current branch" };
};
