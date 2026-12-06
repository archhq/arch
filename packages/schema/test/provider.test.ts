import { describe, expect, it } from "vitest";
import { ProviderName, ProvidersFile, Role } from "../src/index.ts";

const claude = { name: "claude", type: "claude-code", command: "claude", model: "opus" };

describe("Role", () => {
  it("lists the five arch roles", () => {
    expect(Role.options).toEqual(["scan", "edit", "plan", "migrate", "fix"]);
  });
});

describe("ProvidersFile", () => {
  it("fills defaults", () => {
    const file = ProvidersFile.parse({ providers: [claude] });

    expect(file.default).toBeNull();
    expect(file.roles).toEqual({});
    expect(file.providers[0]?.enabled).toBe(true);
  });

  it("accepts roles that point at known providers", () => {
    const file = ProvidersFile.parse({
      default: "claude",
      providers: [claude, { ...claude, name: "fast", model: "haiku" }],
      roles: { scan: "fast", migrate: "claude" },
    });

    expect(file.roles).toEqual({ scan: "fast", migrate: "claude" });
  });

  it("rejects duplicate names, an unknown default and an unknown role target", () => {
    const result = ProvidersFile.safeParse({
      default: "nope",
      providers: [claude, claude],
      roles: { migrate: "ghost" },
    });

    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((issue) => issue.message).join("\n");
    expect(messages).toMatch(/duplicate provider name "claude"/);
    expect(messages).toMatch(/default "nope" is not a provider/);
    expect(messages).toMatch(/role migrate points at unknown provider "ghost"/);
  });

  it("rejects a role arch does not have", () => {
    expect(
      ProvidersFile.safeParse({ providers: [claude], roles: { review: "claude" } }).success,
    ).toBe(false);
  });
});

describe("ProviderName", () => {
  it.each(["claude", "codex-2", "my.provider_1"])("accepts %s", (name) => {
    expect(ProviderName.safeParse(name).success).toBe(true);
  });

  it.each(["a b", "-x", "", "x".repeat(41)])("rejects %j", (name) => {
    expect(ProviderName.safeParse(name).success).toBe(false);
  });
});
