import { planBatches, readSourceFiles } from "@arch/facts";
import type { FakeRunInput } from "@arch/providers";
import type { ReportedFile, Spec } from "@arch/schema";
import { mapFiles } from "@arch/spec";
import { type FixtureRepo, createFixtureRepo } from "@arch/testkit";

export const MODULES = 5;
export const FILES_PER_MODULE = 30;

export const generatedSpec = {
  name: "generated",
  layers: { order: ["core"] },
  modules: Object.fromEntries(
    Array.from({ length: MODULES }, (_, index) => [
      `m${index}`,
      { layer: "core", path: `src/m${index}` },
    ]),
  ),
};

const importLine = (module: number, file: number) =>
  `import { value } from "../m${(module + 1) % MODULES}/f${file}.ts";`;

export const generatedFiles = (): Record<string, string> =>
  Object.fromEntries(
    Array.from({ length: MODULES * FILES_PER_MODULE }, (_, index) => {
      const module = Math.floor(index / FILES_PER_MODULE);
      const file = index % FILES_PER_MODULE;
      return [
        `src/m${module}/f${file}.ts`,
        `${importLine(module, file)}\nexport const value = ${index};\n`,
      ];
    }),
  );

export const createGeneratedRepo = (): FixtureRepo =>
  createFixtureRepo({
    ...generatedFiles(),
    "arch/spec.js": `export default ${JSON.stringify(generatedSpec)};\n`,
  });

export const truthfulReport = (path: string): ReportedFile => {
  const [, module, file] = /^src\/m(\d+)\/f(\d+)\.ts$/.exec(path) ?? [];
  const target = `src/m${(Number(module) + 1) % MODULES}/f${file}.ts`;
  const text = importLine(Number(module), Number(file));
  return { path, edges: [{ line: 1, kind: "import", to: target, symbols: ["value"], text }] };
};

export const scanRunsFor = (
  repo: FixtureRepo,
  spec: Spec,
  paths: readonly string[],
  report: (path: string) => ReportedFile = truthfulReport,
): FakeRunInput[] => {
  const sources = readSourceFiles(repo.root, paths);
  return planBatches(sources.files, mapFiles(spec, paths)).map((batch) => ({
    match: { kind: "scan", promptIncludes: `- ${batch.files[0]!.path}\n` },
    calls: [
      { tool: "report_edges", args: { files: batch.files.map((file) => report(file.path)) } },
    ],
    message: "done",
  }));
};
