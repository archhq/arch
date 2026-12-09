import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openStore, projectStatePath } from "@arch/store";
import {
  type FixtureRepo,
  discordPokerRepo,
  gitTestEnv,
  importEdgesOf,
  withDeliberateViolation,
} from "@arch/testkit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type TestEnv, fakeProvidersJson, testContext } from "./helpers.ts";
import { createPokerProject, writeTruthfulFacts } from "./poker-project.ts";

let t: TestEnv;
let repo: FixtureRepo;
beforeEach(() => {
  for (const [key, value] of Object.entries(gitTestEnv())) {
    if (key.startsWith("GIT_")) vi.stubEnv(key, value);
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  t?.cleanup();
  repo?.cleanup();
});

const ENGINE = "src/domain/poker/engine.ts";
const CLEAN_ENGINE = discordPokerRepo[ENGINE]!;

const forbidStorage = {
  rationale: "the poker engine must not know how tables are stored",
  ops: [
    {
      op: "addRule",
      rule: { id: "poker-no-storage", forbid: { from: "poker", to: "storage" } },
    },
  ],
};

describe("arch edit --migrate on discord-poker, offline", () => {
  it("plans from the approved patch, migrates in a worktree, and leaves the working copy alone", async () => {
    repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
    writeTruthfulFacts(repo);
    repo.write({ ".gitignore": ".arch\n" });
    repo.commit("facts");
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    t.script({
      runs: [
        {
          match: { kind: "edit" },
          calls: [{ tool: "propose_spec_patch", args: forbidStorage }],
          message: "done",
        },
        {
          match: { kind: "plan" },
          calls: [
            {
              tool: "submit_plan",
              args: {
                tasks: [
                  {
                    id: "T1",
                    title: "Poker engine stops using storage",
                    goal: "Remove the import of the table repo from the engine",
                    ruleIds: ["poker-no-storage", "domain-pure", "layers", "via-contracts"],
                    files: [ENGINE],
                  },
                ],
              },
            },
          ],
        },
        {
          match: { kind: "migrate" },
          writes: { [ENGINE]: CLEAN_ENGINE },
          calls: [
            { tool: "report_task_done", args: { summary: "engine no longer imports storage" } },
          ],
        },
        {
          match: { kind: "scan" },
          calls: [
            {
              tool: "report_edges",
              args: { files: [{ path: ENGINE, edges: importEdgesOf(ENGINE, CLEAN_ENGINE) }] },
            },
          ],
        },
      ],
    });
    const head = repo.git("rev-parse", "HEAD");
    const specBefore = readFileSync(join(repo.root, "arch", "spec.js"), "utf8");
    const engineBefore = readFileSync(join(repo.root, ENGINE), "utf8");

    const exit = await t.run("edit", "forbid poker from using storage", "--yes", "--migrate");

    expect([exit, t.stderr()]).toEqual([0, expect.any(String)]);
    expect(t.stderr()).toContain("✓ T1 committed");
    expect(t.stdout()).toContain("Migration on branch");
    expect(t.stdout()).toContain("1 of 1 task committed");
    expect(repo.git("rev-parse", "HEAD")).toBe(head);
    expect(repo.git("status", "--porcelain")).toBe("");
    expect(readFileSync(join(repo.root, "arch", "spec.js"), "utf8")).toBe(specBefore);
    expect(readFileSync(join(repo.root, ENGINE), "utf8")).toBe(engineBefore);

    const store = openStore(projectStatePath(repo.root));
    try {
      const migration = (await store.migrations.latest())!;
      expect(migration.status).toBe("done");
      const branchSpec = repo.git("show", `${migration.branch}:arch/spec.js`);
      expect(branchSpec).toContain("poker-no-storage");
      expect(repo.git("show", `${migration.branch}:${ENGINE}`)).not.toContain("infra/storage");
      expect((await store.proposals.latest())?.status).toBe("approved");
    } finally {
      store.close();
    }
  });
});
