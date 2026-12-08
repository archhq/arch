import { Spec, Violation } from "@arch/schema";
import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { checkRules, compareViolations } from "../src/index.ts";
import { factsOf } from "./fixture.ts";

const spec = Spec.parse(discordPokerSpec);

const cleanEdges = [
  { from: "src/app/lobby/lobby.ts", to: "src/domain/poker/engine.ts" },
  { from: "src/app/session/session.ts", to: "src/domain/poker/engine.ts" },
  { from: "src/app/session/session.ts", to: "external:discord-api" },
];

describe("checkRules on discord-poker", () => {
  it("passes clean code", () => {
    const result = checkRules({ spec, facts: factsOf(cleanEdges), unmapped: "warn" });

    expect(result.violations.filter((violation) => violation.severity === "error")).toEqual([]);
    expect(result.mapping.hasErrors).toBe(false);
    expect(result.graph.edges).toHaveLength(3);
  });

  it("catches a deliberate violation: the domain reaching into storage", () => {
    const facts = factsOf([
      ...cleanEdges,
      { from: "src/domain/poker/engine.ts", to: "src/infra/storage/tables.ts", line: 3 },
    ]);

    const errors = checkRules({ spec, facts, unmapped: "warn" }).violations.filter(
      (violation) => violation.severity === "error",
    );

    expect(errors.map((violation) => violation.id)).toEqual([
      "domain-pure:poker→storage",
      "layers:poker→storage",
      "via-contracts:poker→storage",
    ]);
    expect(errors.every((violation) => Violation.safeParse(violation).success)).toBe(true);
    expect(errors[0]).toMatchObject({
      why: "domain must not depend on transport, infra",
      evidence: [{ kind: "edge", file: "src/domain/poker/engine.ts", line: 3 }],
    });
  });
});

describe("compareViolations", () => {
  it("puts errors first, then sorts by rule and id", () => {
    const violation = (id: string, rule: string, severity: "error" | "warning") =>
      ({ id, rule, severity }) as Violation;

    const sorted = [
      violation("b", "z", "warning"),
      violation("c", "a", "error"),
      violation("a", "a", "error"),
    ].sort(compareViolations);

    expect(sorted.map((item) => item.id)).toEqual(["a", "c", "b"]);
  });
});
