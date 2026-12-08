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

  it("rescans nothing when nothing changed and leaves facts.json byte for byte the same", async () => {
    repo = createGeneratedRepo();
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    t.script({ runs: scanRunsFor(repo, Spec.parse(generatedSpec), allPaths()) });
    await t.run("scan");
    const first = readFileSync(join(repo.root, "arch", "facts.json"));

    expect(await t.run("scan")).toBe(0);

    expect(readFileSync(join(repo.root, "arch", "facts.json")).equals(first)).toBe(true);
    expect(t.fakes.at(-1)?.calls).toEqual([]);
    expect(t.stdout()).toMatch(/✓ arch[\\/]facts\.json is up to date \(150 unchanged\)/);
  });

  it("rescans only the changed file and drops a deleted one", async () => {
    repo = createGeneratedRepo();
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    const spec = Spec.parse(generatedSpec);
    t.script({ runs: scanRunsFor(repo, spec, allPaths()) });
    await t.run("scan");
    repo.write({
      "src/m1/f3.ts": `// edited\n${readFileSync(join(repo.root, "src/m1/f3.ts"), "utf8")}`,
    });
    repo.remove("src/m2/f9.ts");
    const edited = { ...truthfulReport("src/m1/f3.ts") };
    edited.edges = edited.edges.map((edge) => ({ ...edge, line: 2 }));
    t.script({
      runs: [
        {
          match: { kind: "scan", promptIncludes: "- src/m1/f3.ts\n" },
          calls: [{ tool: "report_edges", args: { files: [edited] } }],
        },
      ],
    });

    expect(await t.run("scan")).toBe(0);

    const calls = t.fakes.at(-1)?.calls ?? [];
    expect(calls).toHaveLength(1);
    expect(calls[0]?.task.prompt).toContain("these 1 files (group: m1)");
    const facts = readFacts();
    expect(facts.files["src/m2/f9.ts"]).toBeUndefined();
    expect(facts.edges.find((edge) => edge.from === "src/m1/f3.ts")?.line).toBe(2);
    expect(facts.edges).toHaveLength(149);
    expect(t.stdout()).toContain("Scanned 1 file (148 unchanged): 1 edge");
  });

  it("rescans every file with --all", async () => {
    repo = createGeneratedRepo();
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    const runs = scanRunsFor(repo, Spec.parse(generatedSpec), allPaths());
    t.script({ runs: [...runs, ...runs] });
    await t.run("scan");

    expect(await t.run("scan", "--all")).toBe(0);
    expect(t.fakes.at(-1)?.calls).toHaveLength(10);
  });

  it("scans everything again when facts.json is broken", async () => {
    repo = createGeneratedRepo();
    repo.write({ "arch/facts.json": "{" });
    t = testContext({ cwd: repo.root });
    fakeProvidersJson(t);
    t.script({ runs: scanRunsFor(repo, Spec.parse(generatedSpec), allPaths()) });

    expect(await t.run("scan")).toBe(0);
    expect(t.stderr()).toContain("arch/facts.json is invalid (not JSON");
    expect(Object.keys(readFacts().files)).toHaveLength(150);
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
