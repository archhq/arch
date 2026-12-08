import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Facts, Spec } from "@arch/schema";
import type { FixtureRepo } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { type TestEnv, fakeProvidersJson, testContext } from "./helpers.ts";
import {
  FILES_PER_MODULE,
  MODULES,
  createGeneratedRepo,
  generatedFiles,
  generatedSpec,
  scanRunsFor,
  truthfulReport,
} from "./scan-fixture.ts";

let t: TestEnv;
let repo: FixtureRepo;
afterEach(() => {
  t?.cleanup();
  repo?.cleanup();
});

const allPaths = () => Object.keys(generatedFiles());

const readFacts = () =>
  Facts.parse(JSON.parse(readFileSync(join(repo.root, "arch", "facts.json"), "utf8")));

describe("arch scan", () => {
  it("scans 150 files on the fake provider into the expected edges", async () => {
    repo = createGeneratedRepo();
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    t.script({ runs: scanRunsFor(repo, Spec.parse(generatedSpec), allPaths()) });

    const code = await t.run("scan");

    expect(code).toBe(0);
    const facts = readFacts();
    expect(Object.keys(facts.files)).toHaveLength(MODULES * FILES_PER_MODULE);
    expect(facts.edges).toHaveLength(MODULES * FILES_PER_MODULE);
    expect(facts.edges).toContainEqual({
      from: "src/m4/f7.ts",
      line: 1,
      kind: "import",
      to: "src/m0/f7.ts",
      symbols: ["value"],
      text: 'import { value } from "../m0/f7.ts";',
    });
    expect(facts.scannedWith).toEqual({ provider: "agent", model: null });
    expect(t.stdout()).toContain("✓ Scanned 150 files: 150 edges");
    expect(t.stderr()).toContain("Scanning 150 files in 10 batches");
    expect(t.stderr()).toContain("  #10 m4: 10 edges");
  });

  it("drops a fabricated edge and lists it in the scan report", async () => {
    repo = createGeneratedRepo();
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    const fabricated = {
      line: 2,
      kind: "import" as const,
      to: "src/m3/f0.ts",
      symbols: [],
      text: 'import { secret } from "../m3/f0.ts";',
    };
    const lying = (path: string) => {
      const truthful = truthfulReport(path);
      return path === "src/m0/f0.ts"
        ? { ...truthful, edges: [...truthful.edges, fabricated] }
        : truthful;
    };
    t.script({
      runs: [
        ...scanRunsFor(repo, Spec.parse(generatedSpec), allPaths(), lying),
        {
          match: { kind: "scan", promptIncludes: "second and last try" },
          calls: [{ tool: "report_edges", args: { files: [lying("src/m0/f0.ts")] } }],
        },
      ],
    });

    expect(await t.run("scan")).toBe(0);
    expect(readFacts().edges.filter((edge) => edge.from === "src/m0/f0.ts")).toHaveLength(1);
    expect(t.stdout()).toContain("Dropped 1 edge without matching evidence:");
    expect(t.stdout()).toContain(
      "  src/m0/f0.ts:2 → src/m3/f0.ts (line 2 reads `export const value = 0;`, not the text you sent)",
    );
    expect(t.stderr()).toContain("  retry #1 m0");
  });

  it("prints the report as JSON", async () => {
    repo = createGeneratedRepo();
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    t.script({ runs: scanRunsFor(repo, Spec.parse(generatedSpec), allPaths()) });

    expect(await t.run("scan", "--json")).toBe(0);
    expect(JSON.parse(t.stdout())).toMatchObject({
      scanned: 150,
      edges: 150,
      failed: [],
      rejected: [],
    });
    expect(t.stderr()).toBe("");
  });

  it("fails with the files the agent never reported", async () => {
    repo = createGeneratedRepo();
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    t.script({ runs: scanRunsFor(repo, Spec.parse(generatedSpec), allPaths()).slice(1) });

    expect(await t.run("scan")).toBe(1);
    expect(t.stdout()).toContain("20 files not scanned; run `arch scan` again:");
    expect(t.stdout()).toContain("fake provider: no scripted run for scan");
  });

  it("needs a scan provider", async () => {
    repo = createGeneratedRepo();
    t = testContext({ cwd: repo.root });

    expect(await t.run("scan")).toBe(1);
    expect(t.stderr()).toContain(
      "The scan role needs an agent. Add one with `arch providers add`.",
    );
  });

  it("stops at an invalid spec with exit 2", async () => {
    repo = createGeneratedRepo();
    repo.write({ "arch/spec.js": "export default { name: 1 };\n" });
    t = testContext({ cwd: repo.root });

    expect(await t.run("scan")).toBe(2);
    expect(t.stderr()).toContain("arch/spec.js is invalid");
  });
});
