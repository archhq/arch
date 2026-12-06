import { describe, expect, it } from "vitest";
import { addUsage, effectiveTokens, emptyUsage, formatTokens } from "../src/index.ts";

describe("addUsage", () => {
  it("adds the fields that are present and keeps the rest", () => {
    const total = addUsage(emptyUsage(), { inputTokens: 10, outputTokens: 5 });

    expect(addUsage(total, { cachedInputTokens: 100 })).toEqual({
      inputTokens: 10,
      outputTokens: 5,
      cachedInputTokens: 100,
    });
  });
});

describe("effectiveTokens", () => {
  it("counts cached input at a tenth", () => {
    expect(effectiveTokens({ inputTokens: 100, outputTokens: 50, cachedInputTokens: 1000 })).toBe(
      250,
    );
  });

  it("treats missing fields as zero", () => {
    expect(effectiveTokens({})).toBe(0);
  });
});

describe("formatTokens", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [1000, "1k"],
    [18_400, "18k"],
    [1_000_000, "1M"],
    [2_500_000, "2.5M"],
    [12_000_000, "12M"],
  ])("formats %d as %s", (count, text) => {
    expect(formatTokens(count)).toBe(text);
  });
});
