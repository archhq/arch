import { describe, expect, it } from "vitest";
import { factsOf, pokerSpec, violationsOf } from "./fixture.ts";

const throughContracts = (why?: string) =>
  pokerSpec({
    rules: [{ id: "via-contracts", onlyThroughContracts: true, ...(why ? { why } : {}) }],
  });

const kindOf = (why?: string) => (facts: ReturnType<typeof factsOf>) =>
  violationsOf(throughContracts(why), facts).filter(
    (violation) => violation.kind === "onlyThroughContracts",
  );

describe("onlyThroughContracts", () => {
  it("allows an edge to a module that provides a contract the user consumes", () => {
    const facts = factsOf([{ from: "src/app/lobby/l.ts", to: "src/domain/poker/p.ts" }]);

    expect(kindOf()(facts)).toEqual([]);
  });

  it("allows a declared dependency", () => {
    const spec = pokerSpec({
      modules: {
        ...pokerSpec().modules,
        discord: {
          layer: "transport",
          path: "src/transport/discord",
          deps: ["ws"],
          provides: [],
          consumes: [],
        },
      },
      rules: [{ id: "via-contracts", onlyThroughContracts: true }],
    });
    const facts = factsOf([{ from: "src/transport/discord/d.ts", to: "src/transport/ws/w.ts" }]);

    expect(
      violationsOf(spec, facts).filter((violation) => violation.kind === "onlyThroughContracts"),
    ).toEqual([]);
  });

  it("reports an edge with neither a contract nor a declared dependency", () => {
    const facts = factsOf([
      { from: "src/transport/discord/d.ts", to: "src/app/lobby/l.ts" },
      { from: "src/transport/discord/d.ts", to: "external:discord-api" },
    ]);

    expect(kindOf("only contracts")(facts)).toEqual([
      expect.objectContaining({
        id: "via-contracts:discord→lobby",
        message: "discord uses lobby without a contract between them or a declared dependency",
        why: "only contracts",
      }),
    ]);
    expect(kindOf()(facts)[0]?.why).toContain("through a contract");
  });
});
