import { Spec } from "@arch/schema";
import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { isGlobPath, mapFiles, mappingReport, matchesModulePath } from "../src/index.ts";

const poker = Spec.parse(discordPokerSpec);

const specWith = (paths: Record<string, string>) =>
  Spec.parse({
    name: "paths",
    layers: { order: ["core"] },
    modules: Object.fromEntries(
      Object.entries(paths).map(([name, path]) => [name, { layer: "core", path }]),
    ),
  });

describe("matchesModulePath", () => {
  it("treats a plain path as a folder and everything under it", () => {
    expect(matchesModulePath("src/app/lobby/index.ts", "src/app/lobby")).toBe(true);
    expect(matchesModulePath("src/app/lobby/deep/x.ts", "src/app/lobby/")).toBe(true);
    expect(matchesModulePath("src/app/lobby", "./src/app/lobby")).toBe(true);
    expect(matchesModulePath("src/app/lobbyist/index.ts", "src/app/lobby")).toBe(false);
  });

  it("matches a glob path with glob rules", () => {
    expect(matchesModulePath("src/a/b.ts", "src/**/*.ts")).toBe(true);
    expect(matchesModulePath("src/a/b.js", "src/**/*.ts")).toBe(false);
    expect(matchesModulePath("lib/x.ts", "{src,lib}/*.ts")).toBe(true);
  });

  it("matches globs case-sensitively with '/' on every platform", () => {
    expect(matchesModulePath("SRC/a.ts", "src/*.ts")).toBe(false);
    expect(matchesModulePath("src\\a.ts", "src/*.ts")).toBe(false);
  });

  it("knows a glob when it sees one", () => {
    expect(isGlobPath("src/*")).toBe(true);
    expect(isGlobPath("src/[ab]")).toBe(true);
    expect(isGlobPath("src/app")).toBe(false);
  });
});

describe("mapFiles", () => {
  it("maps each file of discord-poker to its module", () => {
    const mapping = mapFiles(poker, [
      "src/domain/poker/engine.ts",
      "src/app/lobby/lobby.ts",
      "src/transport/ws/server.ts",
    ]);

    expect(mapping.moduleOf).toEqual({
      "src/app/lobby/lobby.ts": "lobby",
      "src/domain/poker/engine.ts": "poker",
      "src/transport/ws/server.ts": "ws",
    });
    expect(mapping.unmapped).toEqual([]);
    expect(mapping.overlaps).toEqual([]);
  });

  it("reports files outside every module, sorted", () => {
    const mapping = mapFiles(poker, ["scripts/seed.ts", "README.md", "src/domain/poker/a.ts"]);

    expect(mapping.unmapped).toEqual(["README.md", "scripts/seed.ts"]);
  });

  it("reports a file two modules claim and gives it to neither", () => {
    const spec = specWith({ app: "src/app", lobby: "src/app/lobby", all: "src/**/*.ts" });

    const mapping = mapFiles(spec, ["src/app/lobby/a.ts", "src/app/b.js"]);

    expect(mapping.overlaps).toEqual([
      { file: "src/app/lobby/a.ts", modules: ["app", "lobby", "all"] },
    ]);
    expect(mapping.moduleOf).toEqual({ "src/app/b.js": "app" });
  });

  it("leaves every file unmapped without a spec", () => {
    expect(mapFiles(undefined, ["b.ts", "a.ts"]).unmapped).toEqual(["a.ts", "b.ts"]);
  });
});

describe("mappingReport", () => {
  const mapping = { moduleOf: {}, unmapped: ["README.md"], overlaps: [] };

  it("warns about unmapped files by default", () => {
    expect(mappingReport(mapping, "warn")).toEqual({
      unmapped: { files: ["README.md"], severity: "warning" },
      overlaps: [],
      hasErrors: false,
    });
  });

  it("fails on unmapped files when the config says error", () => {
    expect(mappingReport(mapping, "error").hasErrors).toBe(true);
    expect(mappingReport({ ...mapping, unmapped: [] }, "error").hasErrors).toBe(false);
  });

  it("always fails on overlaps", () => {
    const overlapping = { ...mapping, overlaps: [{ file: "a.ts", modules: ["x", "y"] }] };

    expect(mappingReport(overlapping, "warn").hasErrors).toBe(true);
  });
});
