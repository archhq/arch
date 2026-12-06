import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { formatSpecIssue, parseSpec } from "../src/index.ts";

describe("parseSpec", () => {
  it("returns the spec with defaults filled", () => {
    const result = parseSpec(discordPokerSpec);

    expect(result.ok && result.spec.modules.discord).toEqual({
      layer: "transport",
      path: "src/transport/discord",
      deps: [],
      provides: [],
      consumes: [],
    });
  });

  it("returns schema errors with their paths and skips the reference checks", () => {
    const result = parseSpec({
      ...discordPokerSpec,
      name: "bad name",
      flows: { f: ["x → nowhere: go"] },
    });

    expect(result.ok ? [] : result.issues.map(formatSpecIssue)).toEqual([
      "name: use letters, digits, '_' or '-', starting with a letter",
    ]);
  });

  it("returns reference errors once the shape is right", () => {
    const result = parseSpec({ ...discordPokerSpec, flows: { f: ["x → nowhere: go"] } });

    expect(result.ok ? [] : result.issues.map((issue) => issue.path)).toEqual([
      "flows.f[0]",
      "flows.f[0]",
    ]);
  });

  it("rejects a value that is not an object", () => {
    expect(parseSpec(42).ok).toBe(false);
    expect(parseSpec(null).ok).toBe(false);
  });
});
