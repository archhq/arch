import type { Facts } from "@arch/schema";
import { describe, expect, it } from "vitest";
import { type ScanResult, filesToScan, mergeFacts } from "../src/index.ts";
import { sourceFile } from "./source-file.ts";

const unchanged = sourceFile("same.ts");
const changed = sourceFile("changed.ts", "// new\n");
const added = sourceFile("added.ts");

const edge = (from: string, to: string) => ({
  from,
  line: 1,
  kind: "import" as const,
  to,
  symbols: [],
  text: "x",
});

const previous: Facts = {
  version: 1,
  scannedWith: { provider: "old", model: null },
  files: {
    "same.ts": { hash: unchanged.hash },
    "changed.ts": { hash: sourceFile("changed.ts", "// old\n").hash },
    "deleted.ts": { hash: sourceFile("deleted.ts").hash },
  },
  edges: [edge("same.ts", "a"), edge("changed.ts", "old"), edge("deleted.ts", "b")],
};

const result = (patch: Partial<ScanResult>): ScanResult => ({
  edges: [],
  scanned: [],
  failed: [],
  rejected: [],
  usage: { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 },
  ...patch,
});

const sources = [unchanged, changed, added];
const scannedWith = { provider: "new", model: "m" };

describe("filesToScan", () => {
  it("picks new and changed files, or every file for a full scan or a first scan", () => {
    expect(filesToScan(sources, previous, false).map((file) => file.path)).toEqual([
      "changed.ts",
      "added.ts",
    ]);
    expect(filesToScan(sources, previous, true)).toHaveLength(3);
    expect(filesToScan(sources, undefined, false)).toHaveLength(3);
  });
});

describe("mergeFacts", () => {
  it("keeps unchanged files, replaces rescanned ones and drops deleted ones", () => {
    const merged = mergeFacts({
      previous,
      sources,
      result: result({
        scanned: ["changed.ts", "added.ts"],
        edges: [edge("changed.ts", "new"), edge("added.ts", "c")],
      }),
      scannedWith,
    });

    expect(merged.files).toEqual({
      "same.ts": { hash: unchanged.hash },
      "changed.ts": { hash: changed.hash },
      "added.ts": { hash: added.hash },
    });
    expect(merged.edges.map((item) => `${item.from}→${item.to}`)).toEqual([
      "same.ts→a",
      "changed.ts→new",
      "added.ts→c",
    ]);
    expect(merged.scannedWith).toEqual(scannedWith);
  });

  it("keeps the old entry of a file that failed, so it stays stale", () => {
    const merged = mergeFacts({
      previous,
      sources,
      result: result({ failed: [{ path: "changed.ts", reason: "x" }] }),
      scannedWith,
    });

    expect(merged.files["changed.ts"]).toEqual(previous.files["changed.ts"]);
    expect(merged.files["added.ts"]).toBeUndefined();
    expect(merged.edges.map((item) => item.to)).toEqual(["a", "old"]);
  });

  it("keeps who scanned when nothing was rescanned", () => {
    expect(
      mergeFacts({ previous, sources: [unchanged], result: result({}), scannedWith }).scannedWith,
    ).toEqual(previous.scannedWith);
    expect(
      mergeFacts({ previous: undefined, sources: [], result: result({}), scannedWith }).scannedWith,
    ).toEqual(scannedWith);
  });
});
