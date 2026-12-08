import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadSpec } from "@arch/spec";
import {
  type FixtureRepo,
  createFixtureRepo,
  discordPokerConfig,
  discordPokerRepo,
  discordPokerSpec,
} from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { type TestEnv, fakeProvidersJson, testContext } from "./helpers.ts";
import { truthfulScanRuns } from "./poker-project.ts";

let t: TestEnv;
let repo: FixtureRepo;
afterEach(() => {
  t?.cleanup();
  repo?.cleanup();
});

const proposeRun = (...specs: unknown[]) => ({
  match: { kind: "edit" as const },
  calls: specs.map((spec) => ({ tool: "propose_spec", args: { spec } })),
  message: "proposed",
});

const setUp = (...specs: unknown[]) => {
  repo = createFixtureRepo({
    ...discordPokerRepo,
    ".gitignore": "node_modules\n",
    "arch/arch.config.js": `export default ${JSON.stringify(discordPokerConfig)};\n`,
  });
  t = testContext({ cwd: repo.root });
  fakeProvidersJson(t);
  t.script({ runs: [...truthfulScanRuns(repo, undefined), proposeRun(...specs)] });
};

describe("arch init", () => {
  it("scans, drafts the spec with the edit agent and writes a spec that loads", async () => {
    setUp(discordPokerSpec);

    expect(await t.run("init", "--yes")).toBe(0);

    const loaded = await loadSpec(join(repo.root, "arch", "spec.js"));
    expect(loaded.ok && Object.keys(loaded.spec.modules)).toEqual([
      "poker",
      "lobby",
      "session",
      "ws",
      "discord",
      "storage",
    ]);
    expect(existsSync(join(repo.root, "arch", "facts.json"))).toBe(true);
    expect(readFileSync(join(repo.root, ".gitignore"), "utf8")).toBe("node_modules\n.arch/\n");
    expect(t.stdout()).toContain("discord-poker: 4 layers, 6 modules, 3 contracts, 4 rules");
    expect(t.stdout()).toContain("✓ passes on the current code");
    expect(t.stdout()).toContain(
      "  lobby  src/app/lobby  1 file  consumes GameEngine, TableRepo\n    → poker",
    );
    expect(t.stdout()).toContain("✓ Wrote arch/spec.js.");
    expect(t.stderr()).toContain("Drafting the spec with agent…");
  });

  it("returns an invalid draft to the agent and takes its fix", async () => {
    const broken = {
      ...discordPokerSpec,
      modules: { ...discordPokerSpec.modules, ghost: { layer: "infra", path: "src/ghost" } },
    };
    setUp(broken, discordPokerSpec);

    expect(await t.run("init", "--yes")).toBe(0);

    const edit = t.fakes.flatMap((fake) => fake.calls).find((call) => call.task.kind === "edit");
    expect(edit?.task.prompt).toContain("Folders (scanned files only):");
    expect(edit?.task.prompt).toContain("src/app/lobby → src/domain/poker (1 edge)");
  });

  it("gives up after the agent fails to propose a valid spec", async () => {
    setUp({ name: "x", layers: { order: ["a"] }, modules: { m: { layer: "b", path: "src" } } });

    expect(await t.run("init", "--yes")).toBe(1);
    expect(t.stderr()).toContain("the edit agent did not propose a valid spec after 1 attempt");
    expect(t.stderr()).toContain('modules.m.layer: unknown layer "b"');
    expect(existsSync(join(repo.root, "arch", "spec.js"))).toBe(false);
  });

  it("prints the draft and writes nothing without --yes outside a terminal", async () => {
    setUp(discordPokerSpec);

    expect(await t.run("init")).toBe(1);
    expect(t.stdout()).toContain("discord-poker: 4 layers");
    expect(t.stderr()).toContain("Run arch init --yes to write this draft");
    expect(existsSync(join(repo.root, "arch", "spec.js"))).toBe(false);
  });

  it("keeps an existing spec unless forced", async () => {
    setUp(discordPokerSpec);
    repo.write({ "arch/spec.js": "export default {};\n" });

    expect(await t.run("init")).toBe(1);
    expect(t.stderr()).toContain("arch/spec.js already exists");
    expect(await t.run("init", "--yes", "--force")).toBe(0);
    expect((await loadSpec(join(repo.root, "arch", "spec.js"))).ok).toBe(true);
  });
});
