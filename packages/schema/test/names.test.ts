import { describe, expect, it } from "vitest";
import { Identifier, Name, RepoPath } from "../src/index.ts";

describe("Name", () => {
  it.each(["poker", "GameEngine", "no-cycles", "layer_2"])("accepts %s", (name) => {
    expect(Name.safeParse(name).success).toBe(true);
  });

  it.each(["", "2fast", "a b", "a.b", "_private", "x".repeat(65)])("rejects %j", (name) => {
    expect(Name.safeParse(name).success).toBe(false);
  });
});

describe("Identifier", () => {
  it.each(["act", "_x", "$el", "nextHand2"])("accepts %s", (name) => {
    expect(Identifier.safeParse(name).success).toBe(true);
  });

  it.each(["", "1a", "a-b", "a b"])("rejects %j", (name) => {
    expect(Identifier.safeParse(name).success).toBe(false);
  });
});

describe("RepoPath", () => {
  it.each(["src/app", "src/**/*.ts", "a.ts"])("accepts %s", (path) => {
    expect(RepoPath.safeParse(path).success).toBe(true);
  });

  it.each(["", "/etc", "../x", "a/../b", "a\\b", "D:/x"])("rejects %j", (path) => {
    expect(RepoPath.safeParse(path).success).toBe(false);
  });
});
