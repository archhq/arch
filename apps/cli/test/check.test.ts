import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { discordPokerRepo, type FixtureRepo, withDeliberateViolation } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { type TestEnv, testContext } from "./helpers.ts";
import { createPokerProject, writeTruthfulFacts } from "./poker-project.ts";

let t: TestEnv;
let repo: FixtureRepo;
afterEach(() => {
  t?.cleanup();
  repo?.cleanup();
});

const checkIn = (files?: Record<string, string>) => {
  repo = createPokerProject(files);
  writeTruthfulFacts(repo);
  t = testContext({ cwd: join(repo.root, "src") });
};

describe("arch check", () => {
  it("passes the discord-poker example with warnings only and no provider", async () => {
    checkIn();

    expect(await t.run("check")).toBe(0);
    expect(t.stdout()).toContain("✓ No violations · ");
    expect(t.stdout()).toContain("1 file(s) belong to no module");
    expect(t.stdout()).toContain("    src/main.ts");
  });

  it("catches the deliberate violation without AI, with its why and evidence", async () => {
    checkIn(withDeliberateViolation(discordPokerRepo));

    expect(await t.run("check")).toBe(1);
    const out = t.stdout();
    expect(out).toContain("domain-pure\n  ✗ poker depends on storage, which domain-pure forbids");
    expect(out).toContain("    why: domain must not depend on transport, infra");
    expect(out).toContain(
      '    src/domain/poker/engine.ts:3  import { createTableRepo } from "../../infra/storage/table-repo.ts";',
    );
    expect(out).toContain("layers\n  ✗ poker (domain) depends on storage (infra), an outer layer");
    expect(out).toMatch(/✗ 3 violations · \d+ warnings?\n$/);
  });

  it("prints the same violations as JSON", async () => {
    checkIn(withDeliberateViolation(discordPokerRepo));

    expect(await t.run("check", "--json")).toBe(1);
    const report = JSON.parse(t.stdout());
    expect(report).toMatchObject({ status: "violations", exitCode: 1, errors: 3 });
    expect(report.violations.map((violation: { id: string }) => violation.id)).toContain(
      "domain-pure:poker→storage",
    );
  });

  it("prints GitHub annotations on the evidence lines", async () => {
    checkIn(withDeliberateViolation(discordPokerRepo));

    expect(await t.run("check", "--format", "github")).toBe(1);
    expect(t.stdout()).toContain(
      "::error file=src/domain/poker/engine.ts,line=3,title=arch domain-pure::poker depends on storage, which domain-pure forbids. Why: domain must not depend on transport, infra",
    );
    expect(t.stdout()).toContain("::warning file=src/main.ts,title=arch mapping::");
    expect(t.stdout()).toMatch(/arch: 3 violations, \d+ warnings?\n$/);
  });

  it("exits 2 with a hint in CI when the facts are stale, without any provider", async () => {
    checkIn();
    repo.write({
      "src/domain/poker/deck.ts": "export const newDeck = () => [];\n",
      "src/domain/poker/new.ts": "x\n",
    });
    repo.remove("src/transport/discord/activity.ts");
    t.ctx.env.CI = "true";

    expect(await t.run("check")).toBe(2);
    expect(t.stdout()).toBe(
      [
        "✗ arch/facts.json is stale: 1 changed, 1 new, 1 deleted",
        "  changed  src/domain/poker/deck.ts",
        "  new      src/domain/poker/new.ts",
        "  deleted  src/transport/discord/activity.ts",
        "Run `arch scan` to update arch/facts.json, then commit it.",
        "",
      ].join("\n"),
    );
    expect(await t.run("check", "--format", "github")).toBe(2);
    expect(t.stdout()).toContain(
      "::error file=src/domain/poker/deck.ts,title=arch%3A stale facts::changed since the last arch scan. Run `arch scan`",
    );
  });

  it("exits 2 when the facts are missing or broken", async () => {
    checkIn();
    rmSync(join(repo.root, "arch", "facts.json"));

    expect(await t.run("check")).toBe(2);
    expect(t.stdout()).toContain("  - arch/facts.json is missing\nRun `arch scan`");

    repo.write({ "arch/facts.json": "[]" });
    expect(await t.run("check", "--json")).toBe(2);
    expect(t.stdout()).toContain('"status": "invalid"');
  });

  it("exits 2 for an invalid spec or config and names the field", async () => {
    checkIn();
    repo.write({
      "arch/spec.js":
        'export default { name: "x", layers: { order: ["a"] }, modules: { m: { layer: "b", path: "src" } } };\n',
    });

    expect(await t.run("check")).toBe(2);
    expect(t.stdout()).toContain('  - arch/spec.js: modules.m.layer: unknown layer "b"');

    repo.write({ "arch/arch.config.js": 'export default { unmapped: "maybe" };\n' });
    expect(await t.run("check", "--format", "github")).toBe(2);
    expect(t.stdout()).toMatch(
      /^::error title=arch%3A invalid project::arch\/arch.config.js: unmapped: /m,
    );
  });

  it("exits 3 on an internal error", async () => {
    checkIn();
    rmSync(join(repo.root, "arch", "facts.json"));
    mkdirSync(join(repo.root, "arch", "facts.json"));

    expect(await t.run("check")).toBe(3);
    expect(t.stderr()).toContain("arch: internal error: EISDIR");
  });

  it("rejects an unknown format", async () => {
    checkIn();

    expect(await t.run("check", "--format", "xml")).toBe(2);
    expect(t.stderr()).toContain('unknown format "xml"');
  });
});
