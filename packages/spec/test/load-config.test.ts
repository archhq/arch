import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { formatSpecIssue, loadConfig, parseConfig, projectPaths } from "../src/index.ts";
import { type SpecDir, createSpecDir, exportDefault } from "./spec-dir.ts";

const dirs: SpecDir[] = [];

const configDir = (config?: unknown): SpecDir => {
  const dir = createSpecDir();
  if (config !== undefined) dir.write("arch/arch.config.js", exportDefault(config));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of dirs.splice(0)) dir.cleanup();
});

describe("loadConfig", () => {
  it("gives the defaults when the project has no config", async () => {
    const dir = configDir();

    const result = await loadConfig(projectPaths(dir.root).configPath);

    expect(result.ok && result.config.unmapped).toBe("warn");
    expect(result.ok && result.config.scan.concurrency).toBe(4);
  });

  it("loads the unmapped setting and scan options", async () => {
    const dir = configDir({ unmapped: "error", scan: { include: ["src/**"], concurrency: 2 } });

    const result = await loadConfig(projectPaths(dir.root).configPath);

    expect(result.ok && result.config).toMatchObject({
      unmapped: "error",
      scan: { include: ["src/**"], exclude: [], concurrency: 2 },
    });
  });

  it("names the field of an invalid config", async () => {
    const dir = configDir({ unmapped: "ignore" });

    const result = await loadConfig(projectPaths(dir.root).configPath);

    expect(result.ok ? [] : result.issues.map(formatSpecIssue)).toEqual([
      expect.stringMatching(/^unmapped: /),
    ]);
  });

  it("rejects a config that is code, with the config's own wording", async () => {
    const dir = configDir();
    dir.write("arch/arch.config.js", "export const x = 1;\n");

    const result = await loadConfig(join(dir.root, "arch", "arch.config.js"));

    expect(result.ok ? [] : result.issues.map(formatSpecIssue)).toEqual([
      "the config must export default the config object",
    ]);
  });

  it("parses a config value directly", () => {
    expect(parseConfig({ unmapped: "error" }).ok).toBe(true);
    expect(parseConfig({ nope: 1 }).ok).toBe(false);
  });
});
