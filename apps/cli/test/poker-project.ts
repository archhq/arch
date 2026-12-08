import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { planBatches, readProjectSources, writeFacts } from "@arch/facts";
import type { FakeRunInput } from "@arch/providers";
import { ArchConfig, FACTS_VERSION, type Spec } from "@arch/schema";
import { mapFiles } from "@arch/spec";
import {
  type FixtureRepo,
  createFixtureRepo,
  discordPokerConfig,
  discordPokerRepo,
  discordPokerSpec,
  importEdgesOf,
} from "@arch/testkit";

const exportDefault = (value: unknown) => `export default ${JSON.stringify(value, null, 2)};\n`;

export const createPokerProject = (files: Record<string, string> = discordPokerRepo): FixtureRepo =>
  createFixtureRepo({
    ...files,
    "arch/spec.js": exportDefault(discordPokerSpec),
    "arch/arch.config.js": exportDefault(discordPokerConfig),
  });

export const writeTruthfulFacts = (repo: FixtureRepo): void => {
  const sources = readProjectSources(repo.root, ArchConfig.parse(discordPokerConfig));
  mkdirSync(join(repo.root, "arch"), { recursive: true });
  writeFacts(join(repo.root, "arch", "facts.json"), {
    version: FACTS_VERSION,
    scannedWith: { provider: "agent", model: null },
    files: Object.fromEntries(sources.files.map((file) => [file.path, { hash: file.hash }])),
    edges: sources.files.flatMap((file) =>
      importEdgesOf(file.path, file.content).map((edge) => ({ from: file.path, ...edge })),
    ),
  });
};

export const truthfulScanRuns = (repo: FixtureRepo, spec: Spec | undefined): FakeRunInput[] => {
  const sources = readProjectSources(repo.root, ArchConfig.parse(discordPokerConfig));
  const mapping = mapFiles(
    spec,
    sources.files.map((file) => file.path),
  );
  return planBatches(sources.files, mapping).map((batch) => ({
    match: { kind: "scan", promptIncludes: `- ${batch.files[0]!.path}\n` },
    calls: [
      {
        tool: "report_edges",
        args: {
          files: batch.files.map((file) => ({
            path: file.path,
            edges: importEdgesOf(file.path, file.content),
          })),
        },
      },
    ],
  }));
};
