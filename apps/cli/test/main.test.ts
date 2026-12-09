import { describe, expect, it } from "vitest";
import { VERSION, createMain } from "@/app/main.ts";
import { testContext } from "./helpers.ts";

describe("arch main command", () => {
  it("is named arch, has a version and the init, scan, check, view, edit, plan, migrate, export, providers and mcp commands", async () => {
    const { ctx } = testContext();
    const main = createMain(ctx);
    const meta = typeof main.meta === "function" ? await main.meta() : await main.meta;
    const subs =
      typeof main.subCommands === "function" ? await main.subCommands() : await main.subCommands;

    expect(meta?.name).toBe("arch");
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(Object.keys(subs ?? {})).toEqual([
      "init",
      "scan",
      "check",
      "view",
      "edit",
      "plan",
      "migrate",
      "export",
      "doctor",
      "providers",
      "mcp",
    ]);
  });
});
