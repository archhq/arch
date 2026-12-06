import { describe, expect, it } from "vitest";
import { AgentAccess, AgentTaskKind, Role } from "../src/index.ts";

describe("AgentTaskKind", () => {
  it("is the same set as the provider roles", () => {
    expect(AgentTaskKind.options).toEqual(Role.options);
  });
});

describe("AgentAccess", () => {
  it("includes write for agents that edit files", () => {
    expect(AgentAccess.options).toEqual(["none", "read", "shell", "write"]);
  });

  it("rejects an access level that does not exist", () => {
    expect(AgentAccess.safeParse("admin").success).toBe(false);
  });
});
