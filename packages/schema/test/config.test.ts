import { describe, expect, it } from "vitest";
import { ArchConfig, DEFAULT_BRANCH_PREFIX } from "../src/index.ts";
import { issuesOf } from "./issues-of.ts";

const documentedConfig = {
  roles: { scan: "claude-fast", edit: "claude", plan: "claude", migrate: "codex", fix: "claude" },
  scan: { include: ["src/**"], exclude: ["**/*.test.*", "dist/**"], concurrency: 4 },
  validate: [
    { id: "types", run: "pnpm check-types" },
    { id: "tests", run: "pnpm test", timeoutSec: 600 },
  ],
  migrate: { maxAttempts: 3, branchPrefix: "arch/migrate-" },
};

describe("ArchConfig", () => {
  it("fills every default from an empty object", () => {
    expect(ArchConfig.parse({})).toEqual({
      roles: {},
      scan: { include: ["**"], exclude: [], concurrency: 4 },
      validate: [],
      migrate: { setup: [], maxAttempts: 3, branchPrefix: DEFAULT_BRANCH_PREFIX },
      unmapped: "warn",
    });
  });

  it("accepts the documented example", () => {
    const config = ArchConfig.parse(documentedConfig);

    expect(config.roles.migrate).toBe("codex");
    expect(config.validate.map((command) => command.id)).toEqual(["types", "tests"]);
    expect(config.validate[0]?.timeoutSec).toBe(600);
  });

  it("rejects unknown keys", () => {
    expect(issuesOf(ArchConfig, { scann: {} })).toEqual(['Unrecognized key: "scann"']);
  });

  it("rejects a role the tool does not have", () => {
    expect(ArchConfig.safeParse({ roles: { review: "claude" } }).success).toBe(false);
  });

  it("rejects a repeated validate id", () => {
    const validate = [
      { id: "tests", run: "pnpm test" },
      { id: "tests", run: "pnpm vitest" },
    ];

    expect(issuesOf(ArchConfig, { validate })).toEqual([
      'validate[1].id: duplicate validate id "tests"',
    ]);
  });

  it.each(["-evil", "a..b", "a//b", "x.lock", ""])(
    "rejects the branch prefix %j",
    (branchPrefix) => {
      expect(ArchConfig.safeParse({ migrate: { branchPrefix } }).success).toBe(false);
    },
  );

  it.each([0, 17, 1.5])("rejects scan concurrency %s", (concurrency) => {
    expect(ArchConfig.safeParse({ scan: { concurrency } }).success).toBe(false);
  });

  it("rejects attempts outside 1 to 10", () => {
    expect(ArchConfig.safeParse({ migrate: { maxAttempts: 0 } }).success).toBe(false);
    expect(ArchConfig.safeParse({ migrate: { maxAttempts: 11 } }).success).toBe(false);
  });

  it("accepts unmapped set to error", () => {
    expect(ArchConfig.parse({ unmapped: "error" }).unmapped).toBe("error");
  });
});
