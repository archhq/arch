import { describe, expect, it } from "vitest";
import { factsOf, flatSpec, violationsOf } from "./fixture.ts";

describe("mapping", () => {
  it("warns about files outside every module, or fails when the config says error", () => {
    const facts = factsOf([], ["src/a/x.ts", "scripts/seed.ts", "README.md"]);
    const spec = flatSpec(["a"]);

    expect(violationsOf(spec, facts)).toEqual([
      {
        id: "mapping:unmapped",
        rule: "mapping",
        kind: "mapping",
        severity: "warning",
        message: "2 file(s) belong to no module",
        why: expect.any(String),
        evidence: [
          { kind: "file", file: "README.md" },
          { kind: "file", file: "scripts/seed.ts" },
        ],
      },
    ]);
    expect(violationsOf(spec, facts, "error")[0]?.severity).toBe("error");
  });

  it("fails on a file two modules claim", () => {
    const spec = flatSpec(["a"], {
      modules: { a: { layer: "core", path: "src" }, b: { layer: "core", path: "src/b" } },
    });

    expect(violationsOf(spec, factsOf([], ["src/b/x.ts"]))).toEqual([
      expect.objectContaining({
        id: "mapping:overlap:src/b/x.ts",
        severity: "error",
        message: "src/b/x.ts belongs to 2 modules: a, b",
        evidence: [
          { kind: "file", file: "src/b/x.ts" },
          { kind: "spec", path: "modules.a.path" },
          { kind: "spec", path: "modules.b.path" },
        ],
      }),
    ]);
  });
});
