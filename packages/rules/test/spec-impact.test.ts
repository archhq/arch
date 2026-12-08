import { type Facts, Patch, type PatchInput, Spec } from "@arch/schema";
import { applyPatch } from "@arch/spec";
import {
  discordPokerRepo,
  discordPokerSpec,
  importEdgesOf,
  withDeliberateViolation,
} from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { specImpact } from "../src/index.ts";
import { factsOf, flatSpec } from "./fixture.ts";

const HASH = `sha256:${"0".repeat(64)}`;
const sources = Object.entries(withDeliberateViolation(discordPokerRepo)).filter(([path]) =>
  path.startsWith("src/"),
);
const facts: Facts = {
  version: 1,
  files: Object.fromEntries(sources.map(([path]) => [path, { hash: HASH }])),
  edges: sources.flatMap(([path, content]) =>
    importEdgesOf(path, content).map((edge) => ({ from: path, ...edge })),
  ),
};
const poker = Spec.parse(discordPokerSpec);

const impactOf = (...ops: PatchInput["ops"]) => {
  const result = applyPatch(poker, Patch.parse({ rationale: "test", ops }));
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return specImpact({ before: poker, after: result.spec, facts, unmapped: "warn" });
};

describe("specImpact on discord-poker with the deliberate violation", () => {
  it("resolves the three poker→storage violations when storage moves into the domain", () => {
    const impact = impactOf(
      { op: "moveModule", name: "storage", layer: "domain" },
      { op: "setDeps", module: "poker", deps: ["storage"] },
    );

    expect(impact.violations.resolved.map((violation) => violation.id).sort()).toEqual([
      "domain-pure:poker→storage",
      "layers:poker→storage",
      "via-contracts:poker→storage",
    ]);
    expect(impact.violations.added).toEqual([]);
    expect(impact.files).toEqual([]);
    expect(impact.modules).toEqual({
      added: [],
      removed: [],
      renamed: [],
      moved: [{ name: "storage", from: "infra", to: "domain" }],
      depsChanged: ["poker"],
    });
    expect(impact.summary).toBe("+0 violations, 3 resolved, 0 files to change, 2 modules changed");
  });

  it("lists the files a new module takes over, and the files that break a new rule", () => {
    const impact = impactOf(
      { op: "addModule", name: "engine", layer: "domain", path: "src/domain/poker/engine.ts" },
      { op: "setPath", name: "poker", path: "src/domain/poker/{contracts,deck}.ts" },
      {
        op: "addRule",
        rule: {
          id: "lobby-alone",
          forbid: { from: "lobby", to: "poker" },
          why: "lobby only lists tables",
        },
      },
    );

    expect(impact.files).toMatchInlineSnapshot(`
      [
        {
          "file": "src/app/lobby/lobby.ts",
          "from": "lobby",
          "reasons": [
            "breaks lobby-alone: lobby depends on poker, which lobby-alone forbids",
          ],
          "to": "lobby",
        },
        {
          "file": "src/domain/poker/engine.ts",
          "from": "poker",
          "reasons": [
            "moves from poker to engine",
            "breaks via-contracts: engine uses poker without a contract between them or a declared dependency",
          ],
          "to": "engine",
        },
      ]
    `);
    expect(impact.modules.added).toEqual(["engine"]);
    expect(impact.summary).toBe("+2 violations, 0 resolved, 2 files to change, 1 module changed");
  });

  it("does not count a rename as moving files or changing violations", () => {
    const impact = impactOf({ op: "renameModule", name: "poker", newName: "cards" });

    expect(impact.modules.renamed).toEqual([{ from: "poker", to: "cards" }]);
    expect(impact.modules.added).toEqual([]);
    expect(impact.modules.depsChanged).toEqual([]);
    expect(impact.files).toEqual([]);
    expect(impact.violations).toMatchObject({ added: [], resolved: [] });
  });

  it("says when a file no longer belongs to any module", () => {
    const impact = impactOf({ op: "setPath", name: "storage", path: "src/infra/db" });

    expect(impact.files).toEqual([
      expect.objectContaining({
        file: "src/infra/storage/table-repo.ts",
        from: "storage",
        reasons: ["no longer belongs to a module (it was in storage); move it under a module path"],
      }),
    ]);
  });

  it("is empty when nothing changes, and spec-only without facts", () => {
    const same = specImpact({ before: poker, after: poker, facts, unmapped: "warn" });
    expect(same).toMatchObject({
      files: [],
      violations: { added: [], resolved: [] },
      summary: "+0 violations, 0 resolved, 0 files to change, 0 modules changed",
    });
    expect(same.violations.kept).toBeGreaterThan(0);

    const result = applyPatch(
      poker,
      Patch.parse({
        rationale: "r",
        ops: [{ op: "addModule", name: "bots", layer: "application", path: "src/bots" }],
      }),
    );
    const specOnly = specImpact({
      before: poker,
      after: result.ok ? result.spec : poker,
      unmapped: "warn",
    });
    expect(specOnly).toMatchObject({
      specOnly: true,
      files: [],
      modules: { added: ["bots"] },
      summary: "no facts yet, so no violations or files, 1 module changed",
    });
  });
});

describe("specImpact on a small flat spec", () => {
  it("adds a module for unmapped files, lists only new evidence, and skips spec evidence", () => {
    const before = flatSpec(["a", "b", "c"], {
      rules: [{ id: "small", maxDeps: { max: 1, of: "a" } }],
    });
    const flatFacts = factsOf([
      { from: "src/a/x.ts", to: "src/b/x.ts", line: 1 },
      { from: "src/a/x.ts", to: "src/c/x.ts", line: 2 },
      { from: "src/a/x.ts", to: "src/d/y.ts", line: 3 },
    ]);
    const result = applyPatch(
      before,
      Patch.parse({
        rationale: "d becomes a module",
        ops: [
          { op: "addModule", name: "d", layer: "core", path: "src/d" },
          { op: "addFlow", name: "talk", steps: ["b → c: hello"] },
        ],
      }),
    );
    if (!result.ok) throw new Error("patch failed");

    const impact = specImpact({ before, after: result.spec, facts: flatFacts, unmapped: "warn" });

    expect(impact.files).toEqual([
      {
        file: "src/a/x.ts",
        from: "a",
        to: "a",
        reasons: [expect.stringMatching(/^breaks small: /)],
      },
      { file: "src/d/y.ts", to: "d", reasons: ["now belongs to d"] },
    ]);
    expect(impact.violations.added.map((violation) => violation.rule).sort()).toEqual([
      "flows",
      "small",
    ]);
    expect(impact.summary).toBe("+2 violations, 2 resolved, 2 files to change, 1 module changed");
  });

  it("reports a removed module as removed, not renamed", () => {
    const before = flatSpec(["a", "b"]);
    const result = applyPatch(
      before,
      Patch.parse({ rationale: "r", ops: [{ op: "removeModule", name: "b" }] }),
    );
    if (!result.ok) throw new Error("patch failed");

    const impact = specImpact({ before, after: result.spec, unmapped: "warn" });

    expect(impact.modules).toMatchObject({ removed: ["b"], renamed: [], added: [] });
  });
});
