import { checkRules } from "@arch/rules";
import { describe, expect, it } from "vitest";
import { withExistingViolations } from "../src/index.ts";
import { changeOf, pokerFacts } from "./fixture.ts";

const lobbyAlone = [
  {
    op: "addRule" as const,
    rule: { id: "lobby-alone", forbid: { from: "lobby", to: "poker" }, why: "lobby lists" },
  },
];

describe("withExistingViolations", () => {
  it("counts the violations the code already has as work, next to the ones the change adds", () => {
    const change = changeOf(lobbyAlone);
    const existing = checkRules({ spec: change.after, facts: pokerFacts, unmapped: "warn" });

    const impact = withExistingViolations(change.impact, existing.violations);

    const rules = impact.violations.added.map((violation) => violation.rule);
    expect(rules).toContain("lobby-alone");
    expect(rules).toContain("domain-pure");
    expect(impact.summary).toMatch(/existing violations? to fix$/);
    expect(impact.specOnly).toBe(false);
  });

  it("does not count a violation twice, and leaves the impact alone when nothing is wrong", () => {
    const change = changeOf(lobbyAlone);
    const existing = checkRules({ spec: change.after, facts: pokerFacts, unmapped: "warn" });
    const once = withExistingViolations(change.impact, existing.violations);

    expect(withExistingViolations(once, existing.violations).violations.added).toHaveLength(
      once.violations.added.length,
    );
    expect(withExistingViolations(change.impact, [])).toBe(change.impact);
  });
});
