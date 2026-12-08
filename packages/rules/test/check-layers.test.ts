import { describe, expect, it } from "vitest";
import { factsOf, pokerSpec, violationsOf } from "./fixture.ts";

describe("layer direction", () => {
  it("allows a dependency on an inner layer or the same layer", () => {
    const facts = factsOf([
      { from: "src/app/lobby/a.ts", to: "src/domain/poker/engine.ts" },
      { from: "src/app/lobby/a.ts", to: "src/app/session/s.ts" },
    ]);

    expect(
      violationsOf(pokerSpec(), facts).filter((violation) => violation.kind === "layers"),
    ).toEqual([]);
  });

  it("reports a dependency on an outer layer with its evidence", () => {
    const facts = factsOf([
      { from: "src/domain/poker/engine.ts", to: "src/infra/storage/db.ts", line: 4 },
    ]);

    expect(
      violationsOf(pokerSpec(), facts).find((violation) => violation.kind === "layers"),
    ).toEqual({
      id: "layers:poker→storage",
      rule: "layers",
      kind: "layers",
      severity: "error",
      message: "poker (domain) depends on storage (infra), an outer layer",
      why: expect.stringContaining("dependencies point inward"),
      evidence: [
        {
          kind: "edge",
          file: "src/domain/poker/engine.ts",
          line: 4,
          to: "src/infra/storage/db.ts",
          text: 'import "src/infra/storage/db.ts"',
        },
      ],
    });
  });
});
