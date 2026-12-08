import { type Facts, Spec, type SpecInput } from "@arch/schema";
import { mapFiles } from "@arch/spec";
import { discordPokerSpec } from "@arch/testkit";
import { buildModuleGraph, checkRules } from "../src/index.ts";

const HASH = `sha256:${"0".repeat(64)}`;

export type EdgeSpec = {
  from: string;
  to: string;
  line?: number;
  kind?: "import" | "call" | "event";
};

export const factsOf = (edges: readonly EdgeSpec[], extraFiles: readonly string[] = []): Facts => {
  const files = [
    ...edges.flatMap((edge) => [edge.from, ...(edge.to.startsWith("external:") ? [] : [edge.to])]),
    ...extraFiles,
  ];
  return {
    version: 1,
    files: Object.fromEntries(files.map((file) => [file, { hash: HASH }])),
    edges: edges.map((edge) => ({
      from: edge.from,
      line: edge.line ?? 1,
      kind: edge.kind ?? "import",
      to: edge.to,
      symbols: [],
      text: `import "${edge.to}"`,
    })),
  };
};

export const pokerSpec = (patch: Partial<SpecInput> = {}): Spec =>
  Spec.parse({ ...discordPokerSpec, rules: [], flows: {}, ...patch });

export const flatSpec = (modules: readonly string[], patch: Partial<SpecInput> = {}): Spec =>
  Spec.parse({
    name: "flat",
    layers: { order: ["core"] },
    modules: Object.fromEntries(
      modules.map((name) => [name, { layer: "core", path: `src/${name}` }]),
    ),
    ...patch,
  });

export const graphOf = (spec: Spec, facts: Facts) =>
  buildModuleGraph(facts, mapFiles(spec, Object.keys(facts.files)));

export const violationsOf = (spec: Spec, facts: Facts, unmapped: "warn" | "error" = "warn") =>
  checkRules({ spec, facts, unmapped }).violations;

export const idsOf = (spec: Spec, facts: Facts) =>
  violationsOf(spec, facts).map((violation) => violation.id);
