import { describe, expect, it } from "vitest";
import { normalizeWhitespace, splitLines, verifyEdge } from "../src/index.ts";

const context = {
  lines: splitLines('import {\tGame }  from "./game";\r\nconst x = 1;\n'),
  knownFiles: new Set(["src/game.ts", "src/a.ts"]),
};

const edge = (patch: object = {}) => ({
  from: "src/a.ts",
  line: 1,
  kind: "import" as const,
  to: "src/game.ts",
  symbols: [],
  text: 'import { Game } from "./game";',
  ...patch,
});

describe("verifyEdge", () => {
  it("accepts an edge whose text matches its line up to whitespace", () => {
    expect(verifyEdge(edge(), context)).toBeUndefined();
    expect(
      verifyEdge(edge({ text: '  import {   Game } from "./game";  ' }), context),
    ).toBeUndefined();
  });

  it("rejects text that is not on the cited line", () => {
    expect(verifyEdge(edge({ line: 2 }), context)).toBe(
      "line 2 reads `const x = 1;`, not the text you sent",
    );
  });

  it("quotes a long line only in part", () => {
    const long = { lines: ["x".repeat(200)], knownFiles: context.knownFiles };

    expect(verifyEdge(edge({ text: "y" }), long)).toBe(
      `line 1 reads \`${"x".repeat(120)}…\`, not the text you sent`,
    );
  });

  it("rejects a line past the end of the file", () => {
    expect(verifyEdge(edge({ line: 9 }), context)).toBe(
      "line 9 is past the end of the file (3 lines)",
    );
  });

  it("rejects a target that is not in the repository or is the file itself", () => {
    expect(verifyEdge(edge({ to: "src/ghost.ts" }), context)).toBe(
      '"src/ghost.ts" is not a file in this repository; use a repository path or external:<name>',
    );
    expect(verifyEdge(edge({ to: "src/a.ts" }), context)).toBe(
      "an edge cannot point at its own file",
    );
  });

  it("accepts a named external target and rejects an empty one", () => {
    expect(verifyEdge(edge({ to: "external:express" }), context)).toBeUndefined();
    expect(verifyEdge(edge({ to: "external:" }), context)).toBe(
      "name the external target, like external:express",
    );
  });

  it("collapses runs of whitespace", () => {
    expect(normalizeWhitespace(" a\t\tb \n c ")).toBe("a b c");
  });
});
