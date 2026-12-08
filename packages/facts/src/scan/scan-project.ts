import type { ArchConfig, Facts, Spec } from "@arch/schema";
import { mapFiles } from "@arch/spec";
import { listProjectFiles } from "../files/list-project-files.ts";
import { type SourceFiles, readSourceFiles } from "../files/read-source-files.ts";
import { type ScannedWith, filesToScan, mergeFacts } from "../store/merge-facts.ts";
import { planBatches } from "./plan-batches.ts";
import { type RunBatch, runScan } from "./run-scan.ts";
import type { ScanEvent } from "./scan-events.ts";
import { type ScanReport, scanReport } from "./scan-report.ts";

export type ScanProjectOptions = {
  root: string;
  spec: Spec | undefined;
  config: ArchConfig;
  previous: Facts | undefined;
  isFullScan: boolean;
  runBatch: RunBatch;
  scannedWith: ScannedWith;
  signal?: AbortSignal;
  onEvent?: (event: ScanEvent) => void;
};

export type ScanProjectResult = { facts: Facts; report: ScanReport };

export type ProjectSources = SourceFiles & { listed: string[] };

export const readProjectSources = (root: string, config: ArchConfig): ProjectSources => {
  const listed = listProjectFiles(root, config.scan);
  return { ...readSourceFiles(root, listed), listed };
};

export const scanProject = async (options: ScanProjectOptions): Promise<ScanProjectResult> => {
  const { root, spec, config, previous } = options;
  const sources = readProjectSources(root, config);
  const changed = filesToScan(sources.files, previous, options.isFullScan);
  const mapping = mapFiles(
    spec,
    sources.files.map((file) => file.path),
  );
  const result = await runScan({
    batches: planBatches(changed, mapping),
    knownFiles: new Set(sources.listed),
    concurrency: config.scan.concurrency,
    runBatch: options.runBatch,
    ...(options.signal ? { signal: options.signal } : {}),
    ...(options.onEvent ? { onEvent: options.onEvent } : {}),
  });
  const facts = mergeFacts({
    previous,
    sources: sources.files,
    result,
    scannedWith: options.scannedWith,
  });
  return {
    facts,
    report: scanReport(result, sources.skipped, sources.files.length - changed.length),
  };
};
