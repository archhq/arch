import { join } from "node:path";
import { discordPokerSpec } from "@arch/testkit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type SpecResult, formatSpecIssue, loadSpec } from "../src/index.ts";
import { type SpecDir, createSpecDir, exportDefault } from "./spec-dir.ts";

const dirs: SpecDir[] = [];

const specDir = (source?: string): SpecDir => {
  const dir = createSpecDir(source);
  dirs.push(dir);
  return dir;
};

const messagesOf = (result: SpecResult): string[] =>
  result.ok ? [] : result.issues.map(formatSpecIssue);

afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of dirs.splice(0)) dir.cleanup();
});

describe("loadSpec", () => {
  it("loads the discord-poker example", async () => {
    const dir = specDir(exportDefault(discordPokerSpec));

    const result = await loadSpec(dir.specPath);

    expect(result.ok && result.spec.name).toBe("discord-poker");
    expect(result.ok && Object.keys(result.spec.modules)).toHaveLength(6);
  });

  it("accepts data built with plain expressions and sibling imports", async () => {
    const dir = specDir(`
import { layers } from "./layers.js";
const names = ["a", "b"];
export default {
  name: "built",
  layers,
  modules: Object.fromEntries(names.map((name) => [name, { layer: "core", path: \`src/\${name}\` }])),
};
`);
    dir.write("arch/layers.js", 'export const layers = { order: ["core"] };\n');

    const result = await loadSpec(dir.specPath);

    expect(result.ok && Object.keys(result.spec.modules)).toEqual(["a", "b"]);
  });

  it("lets the spec read files inside its own folder", async () => {
    const dir = specDir(`
import { readFileSync } from "node:fs";
const name = readFileSync(new URL("./name.txt", import.meta.url), "utf8").trim();
export default { name, layers: { order: ["core"] }, modules: {} };
`);
    dir.write("arch/name.txt", "from-file\n");

    const result = await loadSpec(dir.specPath);

    expect(result.ok && result.spec.name).toBe("from-file");
  });

  it("loads a spec in a project without type module", async () => {
    const dir = specDir(exportDefault({ name: "x", layers: { order: ["core"] }, modules: {} }));
    dir.write("package.json", "{}");

    const result = await loadSpec(dir.specPath);

    expect(result.ok).toBe(true);
  });

  it("reports the path of a schema error", async () => {
    const spec = {
      ...discordPokerSpec,
      modules: {
        ...discordPokerSpec.modules,
        lobby: { layer: "application", path: "src/app/lobby", consumes: ["GameEngine", 42] },
      },
    };
    const dir = specDir(exportDefault(spec));

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual([
      "modules.lobby.consumes[1]: Invalid input: expected string, received number",
    ]);
  });

  it("reports a reference to a layer that does not exist", async () => {
    const spec = {
      ...discordPokerSpec,
      modules: { ...discordPokerSpec.modules, poker: { layer: "core", path: "src/domain/poker" } },
    };
    const dir = specDir(exportDefault(spec));

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual([
      'modules.poker.layer: unknown layer "core" (declared: domain, application, transport, infra)',
    ]);
  });
});

describe("loadSpec data-only check", () => {
  const spec = (extra: string) => `
export default {
  name: "x",
  layers: { order: ["core"] },
  modules: { a: { layer: "core", path: "src/a" } },
  ${extra}
};
`;

  it.each([
    [
      "a function",
      "rules: [{ id: 'r', noCycles: true, check() {} }],",
      "rules[0].check",
      "functions are not allowed; a spec is data, not code",
    ],
    [
      "an arrow function",
      "flows: { f: () => [] },",
      "flows.f",
      "functions are not allowed; a spec is data, not code",
    ],
    [
      "undefined",
      "rules: [{ id: 'r', noCycles: true, why: undefined }],",
      "rules[0].why",
      "undefined is not data; remove the key",
    ],
    [
      "a Date",
      "contracts: { C: { schema: { at: new Date(0) } } },",
      "contracts.C.schema.at",
      "Date instances are not allowed; use plain objects and arrays",
    ],
    [
      "a Map",
      "contracts: { C: { schema: new Map() } },",
      "contracts.C.schema",
      "Map instances are not allowed; use plain objects and arrays",
    ],
    [
      "a symbol",
      "contracts: { C: { schema: { s: Symbol('x') } } },",
      "contracts.C.schema.s",
      "symbol values are not allowed",
    ],
    [
      "a bigint",
      "contracts: { C: { schema: { n: 1n } } },",
      "contracts.C.schema.n",
      "bigint values are not allowed",
    ],
    [
      "NaN",
      "contracts: { C: { schema: { n: NaN } } },",
      "contracts.C.schema.n",
      "numbers must be finite",
    ],
    [
      "a getter",
      "contracts: { C: { get schema() { return {}; } } },",
      "contracts.C.schema",
      "getters and setters are not allowed",
    ],
    [
      "an array hole",
      "flows: { f: [, 'a → a: go'] },",
      "flows.f[0]",
      "array holes are not allowed",
    ],
  ])("rejects %s", async (_label, extra, path, message) => {
    const dir = specDir(spec(extra));

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual([`${path}: ${message}`]);
  });

  it("rejects a circular reference", async () => {
    const dir = specDir(`
const spec = { name: "x", layers: { order: ["core"] }, modules: {} };
spec.modules.self = spec;
export default spec;
`);

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual(["modules.self: circular reference"]);
  });

  it("stops listing after twenty problems", async () => {
    const functions = Array.from({ length: 30 }, (_, index) => `f${index}() {}`).join(", ");
    const dir = specDir(spec(`contracts: { C: { schema: { ${functions} } } },`));

    const result = await loadSpec(dir.specPath);

    expect(result.ok ? 0 : result.issues.length).toBe(20);
  });
});

describe("loadSpec sandbox", () => {
  it("rejects reading a file outside the spec folder", async () => {
    const dir = specDir(`
import { readFileSync } from "node:fs";
export default { name: readFileSync(new URL("../secret.txt", import.meta.url), "utf8") };
`);
    dir.write("secret.txt", "hunter2\n");

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual([
      expect.stringContaining("the spec may only read files in its own folder"),
    ]);
    expect(JSON.stringify(result)).not.toContain("hunter2");
  });

  it("rejects running a process", async () => {
    const dir = specDir(`
import { execSync } from "node:child_process";
export default { name: execSync("echo hi").toString() };
`);

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual([
      expect.stringContaining("may not run processes or threads"),
    ]);
  });

  it("hides the environment of the caller", async () => {
    vi.stubEnv("ARCH_TEST_SECRET", "leaked");
    const dir = specDir(`
export default {
  name: process.env.ARCH_TEST_SECRET === undefined ? "hidden" : "leaked",
  layers: { order: ["core"] },
  modules: {},
};
`);

    const result = await loadSpec(dir.specPath);

    expect(result.ok && result.spec.name).toBe("hidden");
  });

  it("stops a spec that never finishes", async () => {
    const dir = specDir("while (true) {}\nexport default {};\n");

    const result = await loadSpec(dir.specPath, { timeoutMs: 600 });

    expect(messagesOf(result)).toEqual([expect.stringContaining("did not finish in 0.6 s")]);
  });

  it("ignores output that the spec prints", async () => {
    const dir = specDir(`
console.log("hello from the spec");
process.stdout.write("ARCH_SPEC_REPLY not json\\n");
export default { name: "noisy", layers: { order: ["core"] }, modules: {} };
`);

    const result = await loadSpec(dir.specPath);

    expect(result.ok && result.spec.name).toBe("noisy");
  });
});

describe("loadSpec failures", () => {
  it("names the missing file", async () => {
    const dir = specDir();

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual([
      `no spec at ${dir.specPath}; create arch/spec.js or run \`arch init\``,
    ]);
  });

  it("rejects a folder in place of a file", async () => {
    const dir = specDir();
    dir.write("arch/spec.js/keep", "");

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual([`${dir.specPath} is not a file`]);
  });

  it("reports a syntax error", async () => {
    const dir = specDir("export default {\n");

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual([expect.stringContaining("the spec failed to load:")]);
  });

  it("reports an error thrown while the spec runs", async () => {
    const dir = specDir('throw new Error("boom");\nexport default {};\n');

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual(["the spec failed to load: boom"]);
  });

  it("asks for an export default", async () => {
    const dir = specDir('export const spec = { name: "x" };\n');

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual(["the spec must export default the spec object"]);
  });

  it("reports a spec whose data is not an object", async () => {
    const dir = specDir("export default 42;\n");

    const result = await loadSpec(dir.specPath);

    expect(result.ok).toBe(false);
  });
});

describe("loadSpec loader problems", () => {
  it("reports a spec that exits before answering", async () => {
    const dir = specDir("process.exit(3);\nexport default {};\n");

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual(["the spec loader stopped without an answer"]);
  });

  it("shows what a crashing spec wrote to stderr", async () => {
    const dir = specDir(
      'process.stderr.write("out of luck\\n");\nprocess.exit(1);\nexport default {};\n',
    );

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual(["the spec loader crashed: out of luck"]);
  });

  it("rejects a spec that produces too much data", async () => {
    const dir = specDir('export default { name: "x".repeat(9_000_000) };\n');

    const result = await loadSpec(dir.specPath);

    expect(messagesOf(result)).toEqual(["the spec produced too much data"]);
  });

  it("refuses a folder whose path would widen the sandbox", async () => {
    const dir = specDir();
    dir.write("a,b/spec.js", exportDefault({ name: "x" }));

    const result = await loadSpec(join(dir.root, "a,b", "spec.js"));

    expect(messagesOf(result)).toEqual([
      "the spec folder path contains ',' or '*'; move the project to another path",
    ]);
  });
});

describe("formatSpecIssue", () => {
  it("leaves out an empty path", () => {
    expect(formatSpecIssue({ path: "", message: "bad" })).toBe("bad");
    expect(formatSpecIssue({ path: "a.b", message: "bad" })).toBe("a.b: bad");
  });
});
