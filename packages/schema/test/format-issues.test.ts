import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formatIssuePath, formatIssues } from "../src/index.ts";

describe("formatIssuePath", () => {
  it("joins keys with dots and indexes with brackets", () => {
    expect(formatIssuePath(["modules", "lobby", "consumes", 1])).toBe("modules.lobby.consumes[1]");
  });

  it("starts with a bracket when the path starts with an index", () => {
    expect(formatIssuePath([0, "name"])).toBe("[0].name");
  });

  it("returns an empty string for the root", () => {
    expect(formatIssuePath([])).toBe("");
  });

  it("writes a symbol key by its description", () => {
    expect(formatIssuePath(["a", Symbol("k")])).toBe("a.Symbol(k)");
  });
});

describe("formatIssues", () => {
  it("prefixes each message with its path", () => {
    const result = z.object({ a: z.array(z.string()) }).safeParse({ a: ["x", 2] });

    expect(result.error && formatIssues(result.error)).toEqual([
      "a[1]: Invalid input: expected string, received number",
    ]);
  });

  it("leaves a root issue without a prefix", () => {
    const result = z.string().safeParse(1);

    expect(result.error && formatIssues(result.error)).toEqual([
      "Invalid input: expected string, received number",
    ]);
  });
});
