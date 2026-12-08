import { describe, expect, it } from "vitest";
import { checkFreshness } from "../src/index.ts";
import { sourceFile } from "./source-file.ts";

const same = sourceFile("same.ts");
const facts = {
  version: 1 as const,
  files: {
    "same.ts": { hash: same.hash },
    "edited.ts": { hash: sourceFile("edited.ts", "old").hash },
    "gone.ts": { hash: same.hash },
  },
  edges: [],
};

describe("checkFreshness", () => {
  it("is fresh when every file hashes as recorded", () => {
    expect(checkFreshness({ ...facts, files: { "same.ts": { hash: same.hash } } }, [same])).toEqual(
      {
        changed: [],
        added: [],
        deleted: [],
        isStale: false,
      },
    );
  });

  it("lists changed, new and deleted files", () => {
    const sources = [same, sourceFile("edited.ts", "new"), sourceFile("new.ts")];

    expect(checkFreshness(facts, sources)).toEqual({
      changed: ["edited.ts"],
      added: ["new.ts"],
      deleted: ["gone.ts"],
      isStale: true,
    });
  });
});
