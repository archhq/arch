import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { type FixtureRepo, discordPokerRepo } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import {
  type DoctorProbes,
  doctorChecks,
  executablesOnPath,
} from "@/features/doctor/lib/doctor-checks.ts";
import { type TestEnv, fakeProvidersJson, testContext } from "./helpers.ts";
import { createPokerProject, writeTruthfulFacts } from "./poker-project.ts";

let t: TestEnv;
let repo: FixtureRepo;
afterEach(() => {
  t?.cleanup();
  repo?.cleanup();
});

const healthy: DoctorProbes = {
  nodeVersion: "v24.1.0",
  archOnPath: ["/home/me/.local/bin/arch", "/usr/bin/arch"],
  gitVersion: "git 2.50.0",
  insideRepo: true,
  providers: [{ name: "claude", isDefault: true, installed: true, version: "2.1.0" }],
  isArchIgnored: true,
  spec: "ok",
  facts: "fresh",
};

const levels = (probes: Partial<DoctorProbes>) =>
  Object.fromEntries(
    doctorChecks({ ...healthy, ...probes }).map((check) => [check.name, check.level]),
  );

describe("doctorChecks", () => {
  it("passes a healthy setup", () => {
    expect(new Set(Object.values(levels({})))).toEqual(new Set(["ok"]));
  });

  it("fails when /usr/bin/arch hides the command, and warns when it is not on PATH", () => {
    expect(levels({ archOnPath: ["/usr/bin/arch", "/home/me/.local/bin/arch"] }).command).toBe(
      "fail",
    );
    expect(levels({ archOnPath: [] }).command).toBe("warn");
  });

  it("fails on an old Node, a missing git or a folder outside a repository", () => {
    expect(levels({ nodeVersion: "v22.4.0" }).node).toBe("fail");
    expect(levels({ gitVersion: undefined }).git).toBe("fail");
    expect(levels({ insideRepo: false }).git).toBe("fail");
  });

  it("reads the providers: none set up, none installed, some missing", () => {
    expect(levels({ providers: [] }).providers).toBe("fail");
    expect(
      levels({ providers: [{ name: "x", isDefault: true, installed: false }] }).providers,
    ).toBe("fail");
    expect(
      levels({
        providers: [
          { name: "x", isDefault: true, installed: true },
          { name: "y", isDefault: false, installed: false },
        ],
      }).providers,
    ).toBe("warn");
  });

  it("warns about .arch not ignored, a missing or stale project, and fails on broken files", () => {
    expect(levels({ isArchIgnored: false }).state).toBe("warn");
    expect(levels({ isArchIgnored: undefined }).state).toBe("ok");
    expect(levels({ spec: "missing" }).spec).toBe("warn");
    expect(levels({ spec: "invalid" }).spec).toBe("fail");
    expect(levels({ facts: "stale" }).facts).toBe("warn");
    expect(levels({ facts: "missing" }).facts).toBe("warn");
    expect(levels({ facts: "invalid" }).facts).toBe("fail");
  });

  it("lists executables in PATH order without repeats", () => {
    const found = executablesOnPath("arch", "/a:/b::/a", ":", (path) => path !== "/b/arch");

    expect(found).toEqual(["/a/arch"]);
  });
});

describe("arch doctor", () => {
  it("reports a healthy project and exits 0", async () => {
    repo = createPokerProject(discordPokerRepo);
    writeTruthfulFacts(repo);
    repo.write({ ".gitignore": ".arch\n" });
    repo.commit("facts");
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    const bin = join(t.dir, "usr-bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "arch"), "#!/bin/sh\n");
    chmodSync(join(bin, "arch"), 0o755);
    t.ctx.env.PATH = [t.ctx.env.PATH, bin, process.env.PATH].join(delimiter);

    const exit = await t.run("doctor");

    expect(t.stdout()).toContain("✓ spec      arch/spec.js is valid");
    expect(t.stdout()).toContain("✓ facts     arch/facts.json matches the files");
    expect(t.stdout()).toContain("✓ state     .arch is ignored by git");
    expect(t.stdout()).toContain("✓ providers");
    expect(exit).toBe(0);
  });

  it("says what to fix outside a project and exits 1 when something is broken", async () => {
    repo = createPokerProject(discordPokerRepo);
    repo.write({ "arch/spec.js": "export default {" });
    t = testContext({ cwd: repo.root });
    t.ctx.env.PATH = [t.ctx.env.PATH, process.env.PATH].join(delimiter);

    const exit = await t.run("doctor");

    expect(t.stdout()).toContain("✗ spec      arch/spec.js is invalid");
    expect(t.stdout()).toContain("✗ providers no provider is set up");
    expect(t.stdout()).toContain("Run arch providers add.");
    expect(t.stdout()).toContain("! state");
    expect(exit).toBe(1);
  });
});
