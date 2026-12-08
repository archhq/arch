import { describe, expect, it } from "vitest";
import { factsOf, flatSpec, pokerSpec, violationsOf } from "./fixture.ts";

describe("maxDeps", () => {
  it("reports a module with more dependencies than allowed, one evidence line per dependency", () => {
    const spec = flatSpec(["a", "b", "c", "d"], { rules: [{ id: "small", maxDeps: { max: 1 } }] });
    const facts = factsOf([
      { from: "src/a/x.ts", to: "src/c/x.ts" },
      { from: "src/a/y.ts", to: "src/c/y.ts" },
      { from: "src/a/x.ts", to: "src/b/x.ts" },
      { from: "src/b/x.ts", to: "src/c/x.ts" },
      { from: "src/a/x.ts", to: "external:lodash" },
    ]);

    expect(violationsOf(spec, facts)).toEqual([
      expect.objectContaining({
        id: "small:a",
        message: "a depends on 2 modules (b, c), more than 1",
        why: "a module may depend on at most 1 other modules",
        evidence: [
          expect.objectContaining({ to: "src/c/x.ts" }),
          expect.objectContaining({ to: "src/b/x.ts" }),
        ],
      }),
    ]);
  });

  it("limits only the modules of the layer it names", () => {
    const spec = pokerSpec({
      rules: [{ id: "lean-domain", maxDeps: { max: 0, of: "domain" }, why: "lean" }],
    });
    const facts = factsOf([
      { from: "src/app/lobby/l.ts", to: "src/domain/poker/p.ts" },
      { from: "src/domain/poker/p.ts", to: "src/app/lobby/l.ts" },
    ]);

    const limited = violationsOf(spec, facts).filter((violation) => violation.kind === "maxDeps");

    expect(limited.map((violation) => [violation.id, violation.why])).toEqual([
      ["lean-domain:poker", "lean"],
    ]);
  });
});
