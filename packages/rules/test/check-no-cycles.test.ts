import { describe, expect, it } from "vitest";
import { factsOf, flatSpec, violationsOf } from "./fixture.ts";

const cycleRule = { rules: [{ id: "no-cycles", noCycles: true as const }] };

describe("noCycles", () => {
  it("reports the full cycle with the evidence of every hop", () => {
    const facts = factsOf([
      { from: "src/a/x.ts", to: "src/b/x.ts", line: 1 },
      { from: "src/b/x.ts", to: "src/c/x.ts", line: 2 },
      { from: "src/c/x.ts", to: "src/a/x.ts", line: 3 },
    ]);

    const [cycle] = violationsOf(flatSpec(["a", "b", "c"], cycleRule), facts);

    expect(cycle).toMatchObject({
      id: "no-cycles:a+b+c",
      kind: "noCycles",
      message: "cycle: a → b → c → a",
      why: "modules in a cycle cannot be understood, tested or changed apart",
    });
    expect(
      cycle?.evidence.map((evidence) => (evidence.kind === "edge" ? evidence.line : 0)),
    ).toEqual([1, 2, 3]);
  });

  it("names every member when the shortest cycle does not cover the component", () => {
    const facts = factsOf([
      { from: "src/a/x.ts", to: "src/b/x.ts" },
      { from: "src/b/x.ts", to: "src/a/x.ts" },
      { from: "src/b/x.ts", to: "src/c/x.ts" },
      { from: "src/c/x.ts", to: "src/a/x.ts" },
    ]);
    const spec = flatSpec(["a", "b", "c"], {
      rules: [{ id: "acyclic", noCycles: true, why: "custom" }],
    });

    expect(violationsOf(spec, facts)[0]).toMatchObject({
      message: "cycle: a → b → a (the cycle joins a, b, c)",
      why: "custom",
    });
  });

  it("is quiet for a graph without cycles", () => {
    const facts = factsOf([{ from: "src/a/x.ts", to: "src/b/x.ts" }]);

    expect(violationsOf(flatSpec(["a", "b"], cycleRule), facts)).toEqual([]);
  });
});
