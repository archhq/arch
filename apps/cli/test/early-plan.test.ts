import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore, projectStatePath } from "@arch/store";
import { afterEach, describe, expect, it } from "vitest";
import { dropPlan } from "@/app/runners/edit/early-plan.ts";
import { latestPlanned } from "@/app/runners/plan/stored-plan.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("dropPlan", () => {
  it("takes a plan nobody approved out of reach of arch migrate", async () => {
    const root = mkdtempSync(join(tmpdir(), "arch-drop-"));
    dirs.push(root);
    const store = openStore(projectStatePath(root));
    const migration = await store.migrations.create({
      branch: "arch/migrate-x",
      worktreePath: join(root, ".arch", "worktrees", "x"),
      baseSha: "abc",
    });
    store.close();
    expect(await latestPlanned(root)).toBeDefined();

    await dropPlan(root, migration, 1000);

    expect(await latestPlanned(root)).toBeUndefined();
  });
});
