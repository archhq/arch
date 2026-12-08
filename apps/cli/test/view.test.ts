import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type FixtureRepo, discordPokerRepo, withDeliberateViolation } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { type TestEnv, testContext } from "./helpers.ts";
import { createPokerProject, writeTruthfulFacts } from "./poker-project.ts";
import { until } from "./until.ts";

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

describe("arch view --html", () => {
  it("prints a tokenized 127.0.0.1 URL, serves the page and stops on Ctrl-C", async () => {
    repo = createPokerProject();
    t = testContext({ cwd: repo.root });

    const running = t.run("view", "--html", "--no-open", "--diff", "HEAD");
    const url = await until(
      () => /http:\/\/127\.0\.0\.1:\d+\/\?token=\S+/.exec(t.stdout())?.[0] ?? "",
      "http",
    );
    const page = await fetch(url);
    const denied = await fetch(url.replace(/token=.*/, "token=nope"));
    process.emit("SIGINT");

    expect(await running).toBe(0);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("arch/spec.js is the same as at HEAD.");
    expect(denied.status).toBe(403);
    expect(t.stdout()).toContain("Serving on 127.0.0.1 only");
  });
});

describe("arch view --diff", () => {
  it("lists what changed in arch/spec.js since HEAD outside a terminal", async () => {
    repo = createPokerProject();
    t = testContext({ cwd: repo.root });

    expect(await t.run("view", "--diff")).toBe(0);
    expect(t.stdout()).toContain("arch/spec.js is the same as at HEAD.");

    const spec = readFileSync(join(repo.root, "arch", "spec.js"), "utf8");
    writeFileSync(
      join(repo.root, "arch", "spec.js"),
      spec.replace('"layer": "infra"', '"layer": "domain"'),
    );
    expect(await t.run("view", "--diff", "--no-open")).toBe(0);
    expect(t.stdout()).toContain("module storage moved from infra to domain");
  });

  it("exits 2 when the ref has no spec", async () => {
    repo = createPokerProject();
    t = testContext({ cwd: repo.root });

    expect(await t.run("view", "--diff", "no-such-ref")).toBe(2);
    expect(t.stderr()).toContain("arch: cannot compare with no-such-ref");
  });
});
