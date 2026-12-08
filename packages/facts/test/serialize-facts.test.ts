import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Facts } from "@arch/schema";
import { afterEach, describe, expect, it } from "vitest";
import { parseFactsText, readFacts, serializeFacts, writeFacts } from "../src/index.ts";

const hash = (digit: string) => `sha256:${digit.repeat(64)}`;

const edge = (from: string, line: number, to: string, symbols: string[] = []) => ({
  from,
  line,
  kind: "import" as const,
  to,
  symbols,
  text: `import "${to}"`,
});

const facts: Facts = {
  version: 1,
  scannedWith: { model: "m", provider: "p" } as Facts["scannedWith"],
  files: { "b.ts": { hash: hash("b") }, "a.ts": { hash: hash("a") } },
  edges: [
    edge("b.ts", 1, "a.ts"),
    edge("a.ts", 9, "b.ts"),
    edge("a.ts", 2, "x.ts", ["z", "y", "z"]),
  ],
};

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const tempFile = () => {
  const dir = mkdtempSync(join(tmpdir(), "arch-facts-"));
  dirs.push(dir);
  return join(dir, "arch", "facts.json");
};

describe("serializeFacts", () => {
  it("sorts files and edges, orders keys and sorts symbols", () => {
    const parsed = JSON.parse(serializeFacts(facts));

    expect(Object.keys(parsed)).toEqual(["version", "scannedWith", "files", "edges"]);
    expect(Object.keys(parsed.scannedWith)).toEqual(["provider", "model"]);
    expect(Object.keys(parsed.files)).toEqual(["a.ts", "b.ts"]);
    expect(
      parsed.edges.map((item: { from: string; line: number }) => `${item.from}:${item.line}`),
    ).toEqual(["a.ts:2", "a.ts:9", "b.ts:1"]);
    expect(parsed.edges[0].symbols).toEqual(["y", "z"]);
    expect(Object.keys(parsed.edges[0])).toEqual(["from", "line", "kind", "to", "symbols", "text"]);
  });

  it("gives the same bytes whatever the input order, and drops duplicate edges", () => {
    const shuffled: Facts = {
      ...facts,
      files: { "a.ts": { hash: hash("a") }, "b.ts": { hash: hash("b") } },
      edges: [...facts.edges].reverse().concat(edge("b.ts", 1, "a.ts")),
    };

    expect(serializeFacts(shuffled)).toBe(serializeFacts(facts));
    expect(serializeFacts(facts).endsWith("}\n")).toBe(true);
  });

  it("orders edges on one line by kind, target, text and symbols", () => {
    const sameLine: Facts = {
      version: 1,
      files: { "a.ts": { hash: hash("a") } },
      edges: [
        { ...edge("a.ts", 1, "c.ts"), symbols: ["b"] },
        { ...edge("a.ts", 1, "c.ts"), symbols: ["a"] },
        { ...edge("a.ts", 1, "c.ts"), text: "a" },
        { ...edge("a.ts", 1, "b.ts"), kind: "call" },
        edge("a.ts", 1, "b.ts"),
      ],
    };

    const edges = JSON.parse(serializeFacts(sameLine)).edges as {
      kind: string;
      to: string;
      text: string;
      symbols: string[];
    }[];

    expect(
      edges.map((item) => `${item.kind} ${item.to} ${item.text} ${item.symbols.join()}`),
    ).toEqual([
      'call b.ts import "b.ts" ',
      'import b.ts import "b.ts" ',
      "import c.ts a ",
      'import c.ts import "c.ts" a',
      'import c.ts import "c.ts" b',
    ]);
    expect(serializeFacts(sameLine)).not.toContain("scannedWith");
  });
});

describe("writeFacts and readFacts", () => {
  it("writes the stable form, skips a write that changes nothing and reads it back", () => {
    const path = tempFile();

    expect(writeFacts(path, facts)).toBe(true);
    expect(writeFacts(path, { ...facts, edges: [...facts.edges].reverse() })).toBe(false);
    expect(readFileSync(path, "utf8")).toBe(serializeFacts(facts));
    expect(readFacts(path)).toEqual({ kind: "ok", facts: JSON.parse(serializeFacts(facts)) });
  });

  it("tells a missing file from an invalid one", () => {
    const path = tempFile();

    expect(readFacts(path)).toEqual({ kind: "missing" });
    writeFacts(path, facts);
    writeFileSync(path, "{");
    expect(readFacts(path)).toMatchObject({
      kind: "invalid",
      message: expect.stringMatching(/^not JSON/),
    });
    expect(parseFactsText('{"version":2}')).toMatchObject({
      kind: "invalid",
      message: expect.stringContaining("version"),
    });
  });

  it("rethrows a read error other than a missing file", () => {
    const path = tempFile();
    writeFacts(path, facts);

    expect(() => readFacts(join(path, ".."))).toThrow(/EISDIR/);
  });
});
