import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createFixtureRepo, type FixtureRepo } from "../src/index.ts";

describe("createFixtureRepo", () => {
  const repos: FixtureRepo[] = [];
  const create = (initial?: Record<string, string>) => {
    const repo = createFixtureRepo(initial);
    repos.push(repo);
    return repo;
  };

  afterEach(() => {
    for (const repo of repos.splice(0)) repo.cleanup();
  });

  it("commits the initial files on main", () => {
    const repo = create({ "src/a.ts": "export const a = 1;\n" });

    expect(repo.git("rev-parse", "--abbrev-ref", "HEAD")).toBe("main");
    expect(readFileSync(join(repo.root, "src/a.ts"), "utf8")).toBe("export const a = 1;\n");
    expect(repo.git("log", "--format=%s")).toBe("initial");
  });

  it("returns the new commit hash and records the message", () => {
    const repo = create({ "a.txt": "1" });

    const hash = repo.commit("change a", { "a.txt": "2" });

    expect(hash).toBe(repo.git("rev-parse", "HEAD"));
    expect(repo.git("log", "-1", "--format=%s")).toBe("change a");
  });

  it("removes files and directories", () => {
    const repo = create({ "dir/b.txt": "b", "c.txt": "c" });

    repo.remove("dir", "c.txt");

    expect(existsSync(join(repo.root, "dir"))).toBe(false);
    expect(existsSync(join(repo.root, "c.txt"))).toBe(false);
  });

  it("deletes the repository on cleanup", () => {
    const repo = createFixtureRepo({ "a.txt": "1" });

    repo.cleanup();

    expect(existsSync(repo.root)).toBe(false);
  });
});
