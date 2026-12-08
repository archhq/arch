import { describe, expect, it } from "vitest";
import { factsOf, pokerSpec, violationsOf } from "./fixture.ts";

describe("consumes and provides", () => {
  it("is quiet when every consumed contract has a provider and every provided one a consumer", () => {
    const contracts = violationsOf(pokerSpec(), factsOf([])).filter(
      (violation) => violation.kind === "contracts",
    );

    expect(contracts).toEqual([]);
  });

  it("warns about a consumed contract nobody provides and a provided one nobody consumes", () => {
    const base = pokerSpec();
    const spec = pokerSpec({
      contracts: {
        ...base.contracts,
        Clock: { methods: ["now"], events: [] },
        Audit: { methods: [], events: [] },
      },
      modules: {
        ...base.modules,
        discord: {
          layer: "transport",
          path: "src/transport/discord",
          deps: [],
          provides: ["Audit"],
          consumes: ["Clock"],
        },
      },
    });

    const contracts = violationsOf(spec, factsOf([])).filter(
      (violation) => violation.kind === "contracts",
    );

    expect(contracts).toEqual([
      {
        id: "contracts:discord:Audit:unused",
        rule: "contracts",
        kind: "contracts",
        severity: "warning",
        message: "discord provides Audit, but no module consumes it",
        why: expect.any(String),
        evidence: [{ kind: "spec", path: "modules.discord.provides[0]" }],
      },
      expect.objectContaining({
        id: "contracts:discord:Clock:no-provider",
        evidence: [{ kind: "spec", path: "modules.discord.consumes[0]" }],
      }),
    ]);
  });
});
