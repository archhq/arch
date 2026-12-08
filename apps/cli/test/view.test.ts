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

describe("arch view", () => {
  it("prints the module list outside a terminal, without a provider", async () => {
    repo = createPokerProject(withDeliberateViolation(discordPokerRepo));
    writeTruthfulFacts(repo);
    t = testContext({ cwd: join(repo.root, "src") });

    expect(await t.run("view")).toBe(0);
    expect(t.stdout()).toContain("domain\n  poker  → storage\n");
    expect(t.stdout()).toContain("  lobby  → poker, storage");
  });

  it("shows the spec alone when there are no facts yet, and notes stale facts", async () => {
    repo = createPokerProject();
    t = testContext({ cwd: repo.root });

    expect(await t.run("view")).toBe(0);
    expect(t.stdout()).toContain("No arch/facts.json yet");

    writeTruthfulFacts(repo);
    repo.write({ "src/main.ts": "export {};\n" });
    expect(await t.run("view")).toBe(0);
    expect(t.stdout()).toContain("Facts are stale for 1 file");
  });

  it("fails with exit 2 on an invalid spec", async () => {
    repo = createPokerProject();
    repo.write({ "arch/spec.js": "export default { name: 1 };\n" });
    t = testContext({ cwd: repo.root });

    expect(await t.run("view")).toBe(2);
  });
});

describe("arch view --flow", () => {
  it("rejects an unknown flow and lists the declared ones", async () => {
    repo = createPokerProject();
    t = testContext({ cwd: repo.root });

    expect(await t.run("view", "--flow", "nope")).toBe(2);
    expect(t.stderr()).toContain('no flow named "nope"');
    expect(t.stderr()).toContain("Flows: playerAction.");
    expect(await t.run("view", "--flow", "playerAction")).toBe(0);
  });
});
