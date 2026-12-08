import { describe, expect, it } from "vitest";
import {
  INIT_SYSTEM_PROMPT,
  buildInitPrompt,
  folderOf,
  summarizeFolderDependencies,
  summarizeTree,
} from "../src/index.ts";

describe("summarizeTree", () => {
  it("counts files per folder down to the depth, indented", () => {
    const tree = summarizeTree(["README.md", "src/a/x.ts", "src/a/deep/er/y.ts", "src/b/z.ts"]);

    expect(tree).toEqual([
      "./ (1 files)",
      "src/ (3 files)",
      "  a/ (2 files)",
      "    deep/ (1 files)",
      "  b/ (1 files)",
    ]);
    expect(folderOf("src/a/deep/er/y.ts")).toBe("src/a/deep");
  });
});

describe("summarizeFolderDependencies", () => {
  it("counts edges between folders and to externals, skipping edges inside a folder", () => {
    const edge = (from: string, to: string) => ({
      from,
      line: 1,
      kind: "import" as const,
      to,
      symbols: [],
      text: "x",
    });
    const facts = {
      version: 1 as const,
      files: {},
      edges: [
        edge("src/a/x.ts", "src/b/y.ts"),
        edge("src/a/z.ts", "src/b/y.ts"),
        edge("src/a/x.ts", "src/a/z.ts"),
        edge("src/b/y.ts", "external:ws"),
      ],
    };

    expect(summarizeFolderDependencies(facts)).toEqual([
      "src/a → src/b (2 edges)",
      "src/b → external:ws (1 edge)",
    ]);
  });
});

describe("buildInitPrompt", () => {
  it("gives the tree and the dependencies, and the draft and feedback when refining", () => {
    const first = buildInitPrompt({ tree: ["src/ (1 files)"], dependencies: [] });
    const refined = buildInitPrompt({
      tree: [],
      dependencies: ["a → b (1 edge)"],
      draft: "export default {};",
      feedback: "merge lobby and session",
    });

    expect(first).toContain("Folders (scanned files only):\nsrc/ (1 files)");
    expect(first).toContain("(none found)");
    expect(first).not.toContain("previous draft");
    expect(refined).toContain("Your previous draft:\nexport default {};");
    expect(refined).toContain("The user reviewed it and asks:\nmerge lobby and session");
    expect(INIT_SYSTEM_PROMPT).toContain("propose_spec");
  });
});
