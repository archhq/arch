import { describe, expect, it } from "vitest";
import { Facts, ReportEdgesInput } from "../src/index.ts";
import { issuesOf } from "./issues-of.ts";

const hash = `sha256:${"a".repeat(64)}`;

const validFacts = {
  version: 1,
  scannedWith: { provider: "claude-code", model: "claude-haiku-5-5" },
  files: {
    "src/app/session/save.ts": { hash },
    "src/infra/storage/db.ts": { hash },
  },
  edges: [
    {
      from: "src/app/session/save.ts",
      line: 3,
      kind: "import",
      to: "src/infra/storage/db.ts",
      symbols: ["db"],
      text: "import { db } from '../../infra/storage/db'",
    },
  ],
};

describe("Facts", () => {
  it("accepts a scan result with evidence", () => {
    const facts = Facts.parse(validFacts);

    expect(facts.edges).toHaveLength(1);
    expect(facts.edges[0]?.line).toBe(3);
  });

  it("defaults edges, symbols and the model", () => {
    const facts = Facts.parse({
      version: 1,
      scannedWith: { provider: "codex" },
      files: { "a.ts": { hash } },
    });

    expect(facts.edges).toEqual([]);
    expect(facts.scannedWith?.model).toBeNull();
    const withEdge = Facts.parse({
      version: 1,
      files: { "a.ts": { hash } },
      edges: [{ from: "a.ts", line: 1, kind: "call", to: "external:fs", text: "readFile()" }],
    });
    expect(withEdge.edges[0]?.symbols).toEqual([]);
  });

  it("requires the format version 1", () => {
    expect(issuesOf(Facts, { ...validFacts, version: 2 })).toEqual([
      "version: Invalid input: expected 1",
    ]);
  });

  it("rejects a short or unprefixed hash", () => {
    const issues = issuesOf(Facts, { version: 1, files: { "a.ts": { hash: "sha256:41ab" } } });

    expect(issues).toEqual(["files.a.ts.hash: use 'sha256:' and 64 hex digits"]);
  });

  it("rejects a line number below 1 and an unknown kind", () => {
    const edge = { ...validFacts.edges[0], line: 0, kind: "require" };

    expect(issuesOf(Facts, { ...validFacts, edges: [edge] })).toEqual([
      "edges[0].line: Too small: expected number to be >=1",
      'edges[0].kind: Invalid option: expected one of "import"|"call"|"event"',
    ]);
  });

  it("rejects an edge from a file that is not listed", () => {
    const edge = { ...validFacts.edges[0], from: "src/unknown.ts" };

    expect(issuesOf(Facts, { ...validFacts, edges: [edge] })).toEqual([
      'edges[0].from: edge from "src/unknown.ts", which is missing in files',
    ]);
  });

  it("rejects a file path that leaves the repository", () => {
    expect(Facts.safeParse({ version: 1, files: { "../x.ts": { hash } } }).success).toBe(false);
  });
});

describe("ReportEdgesInput", () => {
  it("accepts a file with no edges and defaults its edges", () => {
    expect(ReportEdgesInput.parse({ files: [{ path: "a.ts" }] })).toEqual({
      files: [{ path: "a.ts", edges: [] }],
    });
  });

  it("needs at least one file and a path inside the repository", () => {
    expect(issuesOf(ReportEdgesInput, { files: [] })).toEqual([expect.stringMatching(/^files: /)]);
    expect(issuesOf(ReportEdgesInput, { files: [{ path: "../x.ts" }] })).toEqual([
      expect.stringMatching(/^files\[0\]\.path: /),
    ]);
  });
});
