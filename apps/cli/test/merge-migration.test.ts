import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createWorktree, mustGit } from "@arch/migrate";
import type { Migration } from "@arch/schema";
import { type FixtureRepo, createFixtureRepo, gitTestEnv } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { mergeMigration } from "@/app/runners/migrate/merge-migration.ts";

let repo: FixtureRepo;
afterEach(() => repo?.cleanup());
const env = gitTestEnv();

const migrate = async (): Promise<Migration> => {
  repo = createFixtureRepo({
    ".gitignore": ".arch\n",
    "arch/spec.js": "export default { old: true };\n",
    "src/a.ts": "export const a = 1;\n",
  });
  repo.write({ "staged.js": "export default { next: true };\n" });
  const baseSha = repo.git("rev-parse", "HEAD");
  const path = join(repo.root, ".arch", "worktrees", "m1");
  const branch = "arch/migrate-m1";
  await createWorktree({
    root: repo.root,
    path,
    branch,
    baseSha,
    stagedSpec: join(repo.root, "staged.js"),
    setup: [],
    env,
  });
  writeFileSync(join(path, "src", "a.ts"), "export const a = 2;\n");
  mustGit(path, ["add", "-A"], env);
  mustGit(path, ["commit", "-m", "task"], env);
  return { id: "m1", branch, worktreePath: path, baseSha } as Migration;
};

describe("mergeMigration", () => {
  it("keeps a copy of the facts the working copy had and lets the branch's state win", async () => {
    const migration = await migrate();
    repo.write({ "arch/facts.json": '{"mine":true}\n' });

    const merged = mergeMigration(repo.root, migration);

    expect(merged).toMatchObject({ ok: true });
    expect(existsSync(join(repo.root, "arch", "facts.json"))).toBe(false);
    const backup = join(repo.root, ".arch", "merge-backup", "m1", "arch", "facts.json");
    expect(readFileSync(backup, "utf8")).toContain("mine");
  });

  it("fast-forwards the branch into the current one and removes the worktree and the branch", async () => {
    const migration = await migrate();

    const merged = mergeMigration(repo.root, migration);

    expect(merged).toMatchObject({ ok: true });
    expect(readFileSync(join(repo.root, "arch", "spec.js"), "utf8")).toContain("next");
    expect(existsSync(migration.worktreePath)).toBe(false);
    expect(repo.git("branch", "--list", migration.branch)).toBe("");
  });

  it("keeps the branch and says why when it cannot fast-forward", async () => {
    const migration = await migrate();
    repo.write({ "other.txt": "x\n" });
    repo.git("add", "-A");
    repo.git("commit", "-m", "moved on");

    const merged = mergeMigration(repo.root, migration);

    expect(merged.ok).toBe(false);
    expect(repo.git("branch", "--list", migration.branch)).toContain(migration.branch);
  });
});
