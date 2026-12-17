import { checkRules } from "@arch/rules";
import { describe, expect, it } from "vitest";
import { proposalViews } from "@/app/runners/edit/proposal-views.ts";
import { pokerViewFacts, pokerViewSpec } from "./view-fixture.ts";

describe("proposalViews", () => {
  it("shows the edge that breaks a rule today and takes it out after, when only the code changes", () => {
    const result = checkRules({ spec: pokerViewSpec, facts: pokerViewFacts, unmapped: "warn" });
    const state = { spec: pokerViewSpec, facts: pokerViewFacts, result, unmapped: "warn" as const };

    const views = proposalViews(state, pokerViewSpec);

    const broken = result.violations.length;
    expect(broken).toBeGreaterThan(0);
    expect(views.before.graph.edges.some((edge) => edge.status === "violation")).toBe(true);
    expect(views.after.graph.edges.some((edge) => edge.status === "violation")).toBe(false);
    expect(views.diff.edges.removed).toEqual([{ from: "poker", to: "storage" }]);
  });

  it("falls back to the spec alone when there is no scan", () => {
    const views = proposalViews({ spec: pokerViewSpec, unmapped: "warn" }, pokerViewSpec);

    expect(views.lines).toEqual([]);
  });
});
