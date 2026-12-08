import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkRules } from "@arch/rules";
import { buildGraph, diffViews, exportFiles } from "@arch/graph";
import { Spec } from "@arch/schema";
import { discordPokerSpec } from "@arch/testkit";
import { describe, expect, it } from "vitest";
import { pokerViewFacts } from "../view-fixture.ts";

const enabled = process.env.ARCH_RENDER === "1";
const MMDC = process.env.MMDC ?? "mmdc";
const D2 = process.env.D2 ?? "d2";
const PUPPETEER = process.env.MMDC_PUPPETEER_CONFIG;

const spec = Spec.parse(discordPokerSpec);
const moved = Spec.parse({
  ...discordPokerSpec,
  modules: {
    ...discordPokerSpec.modules,
    storage: { ...discordPokerSpec.modules.storage, layer: "domain" },
    bots: { layer: "application", path: "src/app/bots", deps: ["lobby"] },
  },
});
const graph = buildGraph({
  spec,
  result: checkRules({ spec, facts: pokerViewFacts, unmapped: "warn" }),
});

const renderAll = (
  format: "mermaid" | "d2",
  render: (input: string, output: string) => string[],
  command: string,
) => {
  const dir = mkdtempSync(join(tmpdir(), `arch-render-${format}-`));
  const failures: string[] = [];
  try {
    const views = diffViews(buildGraph({ spec }), buildGraph({ spec: moved }));
    const diffed = exportFiles(views.together.graph, format, views.together.styles).map((file) => ({
      ...file,
      path: `diff-${file.path.replace("/", "-")}`,
    }));
    for (const file of [...exportFiles(graph, format), ...diffed]) {
      const input = join(dir, file.path);
      mkdirSync(dirname(input), { recursive: true });
      writeFileSync(input, file.content);
      const result = spawnSync(command, render(input, `${input}.svg`), { encoding: "utf8" });
      if (result.status !== 0)
        failures.push(`${file.path}: ${result.stderr || result.error?.message}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return failures;
};

describe.skipIf(!enabled)("exported diagrams render", () => {
  it("renders every Mermaid file with mermaid-cli", () => {
    const failures = renderAll(
      "mermaid",
      (input, output) => [...(PUPPETEER ? ["-p", PUPPETEER] : []), "-q", "-i", input, "-o", output],
      MMDC,
    );

    expect(failures).toEqual([]);
  });

  it("renders every D2 file with d2", () => {
    const failures = renderAll("d2", (input, output) => [input, output], D2);

    expect(failures).toEqual([]);
  });
});
