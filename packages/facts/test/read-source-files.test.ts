import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFixtureRepo } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import { MAX_SOURCE_BYTES, hashContent, readSourceFiles } from "../src/index.ts";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

describe("readSourceFiles", () => {
  it("reads text files with their sha256 and skips binary, large and missing ones", () => {
    const repo = createFixtureRepo();
    cleanups.push(repo.cleanup);
    repo.write({ "a.ts": "export const a = 1;\n", "big.txt": "x".repeat(MAX_SOURCE_BYTES + 1) });
    writeFileSync(join(repo.root, "logo.png"), Buffer.from([0x89, 0x50, 0x00, 0x01]));

    const read = readSourceFiles(repo.root, ["a.ts", "big.txt", "logo.png", "gone.ts"]);

    expect(read.files).toEqual([
      {
        path: "a.ts",
        content: "export const a = 1;\n",
        hash: hashContent("export const a = 1;\n"),
      },
    ]);
    expect(read.skipped).toEqual([
      { path: "big.txt", reason: "larger than 512 KB" },
      { path: "logo.png", reason: "binary" },
      { path: "gone.ts", reason: "unreadable: ENOENT" },
    ]);
  });

  it("hashes as sha256 with a prefix", () => {
    expect(hashContent("")).toBe(
      "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });
});
