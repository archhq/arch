import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type FixtureRepo, discordPokerRepo, withDeliberateViolation } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { type TestEnv, testContext } from "./helpers.ts";
import { createPokerProject, writeTruthfulFacts } from "./poker-project.ts";

let t: TestEnv;
let repo: FixtureRepo;
afterEach(() => {
  t?.cleanup();
  repo?.cleanup();
});

const setUp = () => {
  repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
  writeTruthfulFacts(repo);
  t = testContext({ cwd: repo.root });
};

describe("arch export", () => {
  it("writes Mermaid diagrams to arch/diagrams and leaves them byte for byte the same on a rerun", async () => {
    setUp();

    expect(await t.run("export", "mermaid")).toBe(0);
    const printed = t.stdout().replaceAll("\\", "/");
    expect(printed).toContain("wrote     arch/diagrams/modules.mmd");
    expect(printed).toContain("wrote     arch/diagrams/flows/playerAction.mmd");
    const modules = readFileSync(join(repo.root, "arch", "diagrams", "modules.mmd"), "utf8");
    expect(modules).toContain('subgraph l_domain["domain"]');
    expect(modules).toContain('m_poker -.->|"domain-pure, layers, via-contracts"| m_storage');

    expect(await t.run("export", "mermaid")).toBe(0);
    expect(t.stdout()).toContain("0 files written, 2 unchanged");
    expect(readFileSync(join(repo.root, "arch", "diagrams", "modules.mmd"), "utf8")).toBe(modules);
  });

  it("writes D2 to another folder, or prints to stdout", async () => {
    setUp();

    expect(await t.run("export", "d2", "--out", "docs/arch")).toBe(0);
    expect(
      readFileSync(join(repo.root, "docs", "arch", "flows", "playerAction.d2"), "utf8"),
    ).toContain("shape: sequence_diagram");
    expect(await t.run("export", "d2", "--stdout")).toBe(0);
    expect(t.stdout()).toContain("# modules.d2\ndirection: down");
    expect(t.stdout()).toContain("# flows/playerAction.d2\nplayerAction {");
  });

  it("rejects a missing or unknown format with exit 2", async () => {
    setUp();

    expect(await t.run("export")).toBe(2);
    expect(t.stderr()).toContain("arch: name a format");
    expect(await t.run("export", "png")).toBe(2);
    expect(t.stderr()).toContain('unknown format "png"');
  });

  it("exports the spec alone before the first scan and says so", async () => {
    repo = createPokerProject();
    t = testContext({ cwd: repo.root });

    expect(await t.run("export", "mermaid", "--stdout")).toBe(0);
    expect(t.stderr()).toContain("No arch/facts.json yet");
    expect(t.stdout()).toContain('m_lobby -->|"GameEngine"| m_poker');
  });

  it("marks what changed since a git revision with --diff", async () => {
    setUp();
    const spec = readFileSync(join(repo.root, "arch", "spec.js"), "utf8");
    writeFileSync(
      join(repo.root, "arch", "spec.js"),
      spec.replace('"layer": "infra"', '"layer": "domain"'),
    );

    expect(await t.run("export", "mermaid", "--diff", "--stdout")).toBe(0);
    expect(t.stderr()).toContain(
      "Marking the changes since HEAD: module storage moved from infra to domain",
    );
    expect(t.stdout()).toContain("  class m_storage moved");
    expect(t.stdout()).toContain("% flows/playerAction.mmd");
  });
});
