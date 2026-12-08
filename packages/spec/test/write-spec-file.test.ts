import { readFileSync } from "node:fs";
import { Patch, type PatchInput, Spec } from "@arch/schema";
import { discordPokerSpec } from "@arch/testkit";
import { afterEach, describe, expect, it } from "vitest";
import {
  REGENERATED_WARNING,
  applyPatch,
  formatDataSource,
  loadSpec,
  updateSpecSource,
  writeSpecFile,
} from "../src/index.ts";
import { randomPatch, seeded } from "./patch-generator.ts";
import { type SpecDir, createSpecDir } from "./spec-dir.ts";

const poker = Spec.parse(discordPokerSpec);
const MODULES = Object.keys(poker.modules);

/** The poker spec as a person would keep it: a header, a comment above every module, inline and block comments. */
const commentedSource = (): string =>
  formatDataSource(discordPokerSpec)
    .replace("export default {", "// discord-poker architecture, kept by hand\nexport default {")
    .replace('name: "discord-poker",', 'name: "discord-poker", // the product name')
    .replace("  rules: [", "  /* Rules: every one says why it exists. */\n  rules: [")
    .replace(
      new RegExp(`^    (${MODULES.join("|")}): \\{$`, "gm"),
      (line, name: string) => `    // about module ${name}\n${line}`,
    );

let dir: SpecDir | undefined;
afterEach(() => {
  dir?.cleanup();
  dir = undefined;
});

const patchOf = (...ops: PatchInput["ops"]): Patch => Patch.parse({ rationale: "test", ops });

describe("writeSpecFile", () => {
  it("keeps comments and rule reasons through 20 random patches in a row", async () => {
    dir = createSpecDir(commentedSource());
    const random = seeded(2024);
    let spec = poker;
    const modes: string[] = [];
    for (let round = 0; round < 20; round++) {
      const patch = randomPatch(random, spec, 1 + random.int(4))!;
      const result = applyPatch(spec, patch);
      if (!result.ok) throw new Error(JSON.stringify(result.issues));
      const update = await writeSpecFile(dir.specPath, spec, result.spec);
      modes.push(update.mode);
      spec = result.spec;

      const source = readFileSync(dir.specPath, "utf8");
      const loaded = await loadSpec(dir.specPath);
      expect(loaded.ok && loaded.spec).toEqual(spec);
      expect(source).toContain("// discord-poker architecture, kept by hand");
      expect(source).toContain("/* Rules: every one says why it exists. */");
      for (const name of MODULES.filter((module) => Object.hasOwn(spec.modules, module)))
        expect(source, `round ${round}, module ${name}`).toContain(`// about module ${name}`);
      for (const rule of spec.rules.filter((entry) => entry.why))
        expect(source).toContain(JSON.stringify(rule.why));
    }

    expect(modes).toEqual(Array(20).fill("edited"));
  });

  it("writes new entries without the empty defaults and leaves unchanged lines alone", async () => {
    dir = createSpecDir(commentedSource());
    const result = applyPatch(
      poker,
      patchOf(
        {
          op: "addModule",
          name: "bots",
          layer: "application",
          path: "src/app/bots",
          consumes: ["GameEngine"],
        },
        { op: "removeRule", id: poker.rules[1]!.id },
        {
          op: "addRule",
          rule: { id: "bots-pure", forbid: { from: "bots", to: "infra" }, why: "bots only play" },
          at: 0,
        },
      ),
    );
    if (!result.ok) throw new Error("patch failed");

    await writeSpecFile(dir.specPath, poker, result.spec);
    const source = readFileSync(dir.specPath, "utf8");

    expect(source).toMatch(
      /bots: \{\s+layer: "application",\s+path: "src\/app\/bots",\s+consumes: \["GameEngine"\],\s+\}/,
    );
    expect(source).not.toContain(`id: "${poker.rules[1]!.id}"`);
    expect(source.indexOf('id: "bots-pure"')).toBeLessThan(
      source.indexOf(`id: "${poker.rules[0]!.id}"`),
    );
    const untouched = commentedSource().split("\n").slice(0, 20);
    expect(source.split("\n").slice(0, 20)).toEqual(untouched);
  });

  it("adds no blank lines of its own and keeps the user's blank lines and final newline", async () => {
    const original = `export default ${JSON.stringify(discordPokerSpec, null, 2)};\n`.replace(
      '  "modules": {',
      '\n  "modules": {',
    );
    dir = createSpecDir(original);
    const result = applyPatch(
      poker,
      patchOf({ op: "setDeps", module: "poker", consumes: ["TableRepo"] }),
    );
    if (!result.ok) throw new Error("patch failed");

    await writeSpecFile(dir.specPath, poker, result.spec);
    const source = readFileSync(dir.specPath, "utf8");
    const blanks = (text: string) => text.split("\n").filter((line) => line.trim() === "").length;

    expect(source.endsWith("};\n")).toBe(true);
    expect(blanks(source)).toBe(blanks(original));
    expect(source).toContain('\n\n  "modules": {');
    expect(source.split("\n").length).toBe(original.split("\n").length + 1);
  });

  it("edits a spec wrapped in a call, and regenerates with a warning when the export is not a literal", () => {
    const after = { ...poker, name: "renamed" };

    const wrapped = updateSpecSource(
      `// hi
export default defineSpec({ name: "discord-poker" });
`,
      poker,
      after,
    );
    expect(wrapped.mode).toBe("edited");
    expect(wrapped.source).toContain('// hi\nexport default defineSpec({ name: "renamed"');

    const computed = updateSpecSource(
      `const spec = ${JSON.stringify(poker)};\nexport default spec;\n`,
      poker,
      after,
    );
    expect(computed).toMatchObject({ mode: "regenerated", warning: REGENERATED_WARNING });
    expect(computed.source).toContain('name: "renamed"');
    expect(updateSpecSource("export default {", poker, after).mode).toBe("regenerated");
  });

  it("falls back to a regenerated file when the edited source would not load as the new spec", async () => {
    dir = createSpecDir(
      `const name = "discord-poker";\nexport default { ...${JSON.stringify(discordPokerSpec)}, name };\n`,
    );
    const after = Spec.parse({ ...poker, name: "renamed" });

    const update = await writeSpecFile(dir.specPath, poker, after);

    expect(update.mode).toBe("regenerated");
    const loaded = await loadSpec(dir.specPath);
    expect(loaded.ok && loaded.spec.name).toBe("renamed");
  });

  it("throws and leaves the file alone when no candidate loads back as the new spec", async () => {
    dir = createSpecDir(commentedSource());
    const impossible = { ...poker, extra: true } as unknown as Spec;

    await expect(writeSpecFile(dir.specPath, poker, impossible)).rejects.toThrow(
      /^arch could not write a spec that loads back: /,
    );
    expect(readFileSync(dir.specPath, "utf8")).toBe(commentedSource());
  });
});
