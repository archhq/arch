import { describe, expect, it } from "vitest";
import { MAX_BATCH_CHARS, MAX_BATCH_FILES, UNMAPPED_GROUP, planBatches } from "../src/index.ts";
import { sourceFile } from "./source-file.ts";

const mapping = (moduleOf: Record<string, string>) => ({ moduleOf, unmapped: [], overlaps: [] });

describe("planBatches", () => {
  it("groups files by module, sorted, with unmapped files in their own group", () => {
    const files = [sourceFile("src/b/1.ts"), sourceFile("README.md"), sourceFile("src/a/1.ts")];

    const batches = planBatches(files, mapping({ "src/a/1.ts": "alpha", "src/b/1.ts": "beta" }));

    expect(
      batches.map((batch) => [batch.id, batch.group, batch.files.map((file) => file.path)]),
    ).toEqual([
      [1, UNMAPPED_GROUP, ["README.md"]],
      [2, "alpha", ["src/a/1.ts"]],
      [3, "beta", ["src/b/1.ts"]],
    ]);
  });

  it("splits a module at the file limit", () => {
    const files = Array.from({ length: MAX_BATCH_FILES + 5 }, (_, index) =>
      sourceFile(`src/m/${String(index).padStart(2, "0")}.ts`),
    );
    const moduleOf = Object.fromEntries(files.map((file) => [file.path, "m"]));

    const batches = planBatches(files, mapping(moduleOf));

    expect(batches.map((batch) => batch.files.length)).toEqual([MAX_BATCH_FILES, 5]);
  });

  it("splits at the size limit but keeps an oversized file whole", () => {
    const half = "x".repeat(MAX_BATCH_CHARS / 2 + 1);
    const files = [
      sourceFile("a.ts", half),
      sourceFile("b.ts", half),
      sourceFile("c.ts", "x".repeat(MAX_BATCH_CHARS * 2)),
    ];

    const batches = planBatches(files, mapping({}));

    expect(batches.map((batch) => batch.files.map((file) => file.path))).toEqual([
      ["a.ts"],
      ["b.ts"],
      ["c.ts"],
    ]);
  });
});
