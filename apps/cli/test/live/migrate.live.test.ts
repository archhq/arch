import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { archPaths, providersPath } from "@arch/store";
import { discordPokerRepo, gitTestEnv, withDeliberateViolation } from "@arch/testkit";
import { afterAll, describe, expect, it } from "vitest";
import { createPokerProject, writeTruthfulFacts } from "../poker-project.ts";

/**
 * Runs the built CLI with a real agent: arch edit --yes --migrate on discord-poker with a deliberate violation.
 * Needs `pnpm --filter @arch/cli build`, and ARCH_LIVE_PROVIDERS pointing at a providers.json to copy
 * (the real one is never touched: the run uses a temp ARCH_HOME). Slow and billed; never part of pnpm test.
 */
const enabled = process.env.ARCH_LIVE === "1" && Boolean(process.env.ARCH_LIVE_PROVIDERS);
const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "dist", "index.js");

const home = mkdtempSync(join(tmpdir(), "arch-live-home-"));
afterAll(() => rmSync(home, { recursive: true, force: true }));

describe.skipIf(!enabled)("arch edit --migrate with a real agent", () => {
  it("moves the code to the new rule in a branch and passes arch check there", () => {
    if (!existsSync(CLI)) throw new Error("build the CLI first: pnpm --filter @arch/cli build");
    const paths = archPaths({ ARCH_HOME: home });
    mkdirSync(dirname(providersPath(paths)), { recursive: true });
    copyFileSync(process.env.ARCH_LIVE_PROVIDERS!, providersPath(paths));
    const repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
    try {
      writeTruthfulFacts(repo);
      repo.write({ ".gitignore": ".arch\n" });
      repo.commit("facts");
      const env = { ...process.env, ...gitTestEnv(), ARCH_HOME: home, ARCH_NO_TTY: "1" };
      const run = (...args: string[]) =>
        spawnSync(process.execPath, [CLI, ...args], { cwd: repo.root, env, encoding: "utf8" });

      const edit = run(
        "edit",
        "--yes",
        "--migrate",
        "the poker domain module must not depend on the storage module",
      );

      expect([edit.status, edit.stderr]).toEqual([0, expect.any(String)]);
      const branch = repo.git("branch", "--list", "arch/*", "--format=%(refname:short)");
      expect(branch).not.toBe("");
      expect(repo.git("status", "--porcelain")).toBe("");
      const worktree = repo
        .git("worktree", "list", "--porcelain")
        .match(/worktree (.*arch.*worktrees.*)/)?.[1];
      expect(worktree).toBeDefined();
      const check = spawnSync(process.execPath, [CLI, "check"], {
        cwd: worktree,
        env,
        encoding: "utf8",
      });
      expect([check.status, check.stdout]).toEqual([0, expect.any(String)]);
    } finally {
      repo.cleanup();
    }
  });
});
