import { afterEach, describe, expect, it } from "vitest";
import { VERSION } from "@/app/main.ts";
import { processContext } from "@/app/process-context.ts";
import { CliError } from "@/shared/lib/errors.ts";
import { type TestEnv, testContext } from "./helpers.ts";

let t: TestEnv;
afterEach(() => t?.cleanup());

describe("runCli", () => {
  it("prints the usage when called without arguments or with --help", async () => {
    t = testContext();

    expect(await t.run()).toBe(0);
    expect(t.stdout()).toContain("providers");
    expect(t.stdout()).toContain("mcp");
    expect(await t.run("-h")).toBe(0);
  });

  it("prints the version", async () => {
    t = testContext();

    expect(await t.run("--version")).toBe(0);
    expect(t.stdout()).toBe(`${VERSION}\n`);
  });

  it("prints the usage of the command a help flag follows", async () => {
    t = testContext();

    expect(await t.run("providers", "add", "--help")).toBe(0);
    expect(t.stdout()).toContain("Add a provider profile");
    expect(await t.run("nope", "--help")).toBe(0);
  });

  it("answers an unknown command with the usage exit code", async () => {
    t = testContext();

    expect(await t.run("nope")).toBe(2);
    expect(t.stderr()).toContain("Run arch --help for usage.");
  });

  it("prints a CliError with its hint and exit code", async () => {
    t = testContext();

    expect(await t.run("providers", "default", "ghost")).toBe(1);
    expect(t.stderr()).toContain('no provider named "ghost"');
    expect(new CliError("x", { exitCode: 7, hint: "h" })).toMatchObject({ exitCode: 7, hint: "h" });
  });

  it("shows the stack of an unexpected error only with ARCH_DEBUG", async () => {
    t = testContext();
    t.ctx.registry.create = () => {
      throw new Error("boom");
    };
    const dir = t.ctx.paths.config;
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      `${dir}/providers.json`,
      JSON.stringify({
        default: "agent",
        providers: [
          { name: "agent", type: "test-agent", command: "x", model: null, enabled: true },
        ],
        roles: {},
      }),
    );

    expect(await t.run("providers", "list")).toBe(1);
    expect(t.stderr()).toBe("boom\n");
    t.ctx.env.ARCH_DEBUG = "1";
    expect(await t.run("providers", "list")).toBe(1);
    expect(t.stderr()).toContain("Error: boom\n    at");
  });
});

describe("processContext", () => {
  it("builds the real context from the environment", () => {
    const ctx = processContext("1.2.3");

    expect(ctx.version).toBe("1.2.3");
    expect(ctx.cwd).toBe(process.cwd());
    expect(ctx.paths.config).toMatch(/arch/);
    expect(ctx.mcpCommand.command).toBe(process.execPath);
    expect(ctx.mcpCommand.args.slice(1, 3)).toEqual(["mcp", "--sessions-dir"]);
    expect(ctx.registry.get("claude-code")).toBeDefined();
    expect(ctx.now()).toBeGreaterThan(0);
  });
});
