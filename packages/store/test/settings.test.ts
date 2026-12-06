import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type ArchPaths,
  SettingsError,
  archPaths,
  loadProviders,
  projectStatePath,
  providersPath,
  saveProviders,
  sessionsPath,
  writeJsonAtomic,
} from "../src/index.ts";

let dir: string;
let paths: ArchPaths;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "arch-settings-"));
  paths = archPaths({ ARCH_HOME: dir });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const claude = {
  name: "claude",
  type: "claude-code",
  command: "claude",
  model: "opus",
  enabled: true,
};

describe("archPaths", () => {
  it("puts everything under ARCH_HOME", () => {
    expect(paths).toEqual({ config: join(dir, "config"), cache: join(dir, "cache") });
    expect(providersPath(paths)).toBe(join(dir, "config", "providers.json"));
    expect(sessionsPath(paths)).toBe(join(dir, "cache", "sessions"));
  });

  it("lets each folder be overridden", () => {
    const overridden = archPaths({ ARCH_HOME: dir, ARCH_CONFIG_DIR: "/c", ARCH_CACHE_DIR: "/k" });

    expect(overridden).toEqual({ config: "/c", cache: "/k" });
  });

  it("uses the standard app folders by default", () => {
    const defaults = archPaths({});

    for (const folder of Object.values(defaults)) expect(folder).toMatch(/arch/);
  });
});

describe("projectStatePath", () => {
  it("keeps the state in the .arch folder of the project", () => {
    expect(projectStatePath(join("repo", "x"))).toBe(join("repo", "x", ".arch", "state.db"));
  });
});

describe("providers.json", () => {
  it("is undefined before the first run and round-trips afterwards", () => {
    expect(loadProviders(paths)).toBeUndefined();

    saveProviders(paths, { default: "claude", providers: [claude], roles: { migrate: "claude" } });

    expect(loadProviders(paths)).toEqual({
      default: "claude",
      providers: [claude],
      roles: { migrate: "claude" },
    });
  });

  it("is written without a $schema key and without a leftover temp file", () => {
    saveProviders(paths, {
      $schema: "https://example.com/x.json",
      default: null,
      providers: [],
      roles: {},
    });

    const text = readFileSync(providersPath(paths), "utf8");
    expect(text).not.toContain("$schema");
    expect(text.endsWith("\n")).toBe(true);
    expect(existsSync(`${providersPath(paths)}.${process.pid}.tmp`)).toBe(false);
  });

  it.skipIf(process.platform === "win32")("is readable by the owner only", () => {
    saveProviders(paths, { default: null, providers: [], roles: {} });

    expect(statSync(providersPath(paths)).mode & 0o777).toBe(0o600);
  });

  it("refuses to save a file that does not validate", () => {
    const save = () => saveProviders(paths, { default: "ghost", providers: [], roles: {} });

    expect(save).toThrow(SettingsError);
    expect(save).toThrow(/providers\.json: default: default "ghost" is not a provider/);
    expect(existsSync(providersPath(paths))).toBe(false);
  });

  it("reports invalid JSON with the file name", () => {
    mkdirSync(dirname(providersPath(paths)), { recursive: true });
    writeFileSync(providersPath(paths), "{ nope");

    expect(() => loadProviders(paths)).toThrow(SettingsError);
    expect(() => loadProviders(paths)).toThrow(/providers\.json: invalid JSON/);
  });

  it("reports a schema error with its path", () => {
    mkdirSync(dirname(providersPath(paths)), { recursive: true });
    writeFileSync(
      providersPath(paths),
      JSON.stringify({ providers: [{ name: "a b", type: "x", command: "x" }] }),
    );

    expect(() => loadProviders(paths)).toThrow(/providers\[0\]\.name: use letters, digits/);
  });
});

describe("writeJsonAtomic", () => {
  it("creates missing folders", () => {
    const file = join(dir, "a", "b", "c.json");

    writeJsonAtomic(file, { ok: true });

    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ ok: true });
  });
});
