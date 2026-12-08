import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findProjectRoot, projectPaths } from "../src/index.ts";
import { createSpecDir, exportDefault } from "./spec-dir.ts";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

describe("findProjectRoot", () => {
  it("finds the folder holding arch/spec.js from a subfolder", () => {
    const dir = createSpecDir(exportDefault({}));
    cleanups.push(dir.cleanup);
    mkdirSync(join(dir.root, "src", "deep"), { recursive: true });

    expect(findProjectRoot(join(dir.root, "src", "deep"))).toBe(dir.root);
    expect(projectPaths(dir.root).factsPath).toBe(join(dir.root, "arch", "facts.json"));
  });

  it("stops at a git root and falls back to the folder itself", () => {
    const root = realpathSync.native(mkdtempSync(join(tmpdir(), "arch-root-")));
    cleanups.push(() => rmSync(root, { recursive: true, force: true }));
    mkdirSync(join(root, "repo", ".git"), { recursive: true });
    mkdirSync(join(root, "repo", "src"), { recursive: true });
    mkdirSync(join(root, "loose"), { recursive: true });

    expect(findProjectRoot(join(root, "repo", "src"))).toBe(join(root, "repo"));
    expect(findProjectRoot(join(root, "loose"))).toMatch(/loose$/);
  });
});
