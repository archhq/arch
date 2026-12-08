import { ScanConfig } from "@arch/schema";
import { createFixtureRepo } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { filterScanFiles, listProjectFiles } from "../src/index.ts";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const scan = (input: object = {}) => ScanConfig.parse(input);

describe("filterScanFiles", () => {
  it("keeps included files, drops excluded ones, lockfiles and arch's own files", () => {
    const paths = [
      "src/a.ts",
      "src/a.ts",
      "src/gen/b.ts",
      "docs/x.md",
      "pnpm-lock.yaml",
      "arch/facts.json",
      ".arch/state.db",
      "web/node_modules/x/index.js",
    ];

    expect(
      filterScanFiles(paths, scan({ include: ["src/**", "web/**"], exclude: ["src/gen/**"] })),
    ).toEqual(["src/a.ts"]);
    expect(filterScanFiles(paths, scan())).toEqual(["docs/x.md", "src/a.ts", "src/gen/b.ts"]);
  });
});

describe("listProjectFiles", () => {
  it("lists tracked and untracked files of a git repo, honouring .gitignore and skipping dotfiles", () => {
    const repo = createFixtureRepo({ "src/a.ts": "a", ".gitignore": "dist\n" });
    cleanups.push(repo.cleanup);
    repo.write({ "src/new.ts": "n", "dist/out.js": "o" });

    expect(listProjectFiles(repo.root, scan())).toEqual(["src/a.ts", "src/new.ts"]);
  });

  it("walks the folder when it is not a git repo", () => {
    const repo = createFixtureRepo();
    cleanups.push(repo.cleanup);
    repo.remove(".git");
    repo.write({ "src/a.ts": "a", "node_modules/x/i.js": "x", "src/deep/b.ts": "b" });

    expect(listProjectFiles(repo.root, scan())).toEqual(["src/a.ts", "src/deep/b.ts"]);
  });
});
