import type { ArchConfig, Facts, Spec } from "@arch/schema";
import { mapFiles } from "@arch/spec";
import { listProjectFiles } from "../files/list-project-files.ts";
import { readSourceFiles } from "../files/read-source-files.ts";
import { type ScannedWith, buildFacts } from "../store/build-facts.ts";
import { planBatches } from "./plan-batches.ts";
import { type RunBatch, runScan } from "./run-scan.ts";
import type { ScanEvent } from "./scan-events.ts";
import { type ScanReport, scanReport } from "./scan-report.ts";

export type ScanProjectOptions = {
  root: string;
  spec: Spec | undefined;
  config: ArchConfig;
  runBatch: RunBatch;
  scannedWith: ScannedWith;
  signal?: AbortSignal;
  onEvent?: (event: ScanEvent) => void;
};

export type ScanProjectResult = { facts: Facts; report: ScanReport };

export const scanProject = async (options: ScanProjectOptions): Promise<ScanProjectResult> => {
  const { root, spec, config } = options;
  const listed = listProjectFiles(root, config.scan);
  const sources = readSourceFiles(root, listed);
  const mapping = mapFiles(
    spec,
    sources.files.map((file) => file.path),
  );
  const result = await runScan({
    batches: planBatches(sources.files, mapping),
    knownFiles: new Set(listed),
    concurrency: config.scan.concurrency,
    runBatch: options.runBatch,
    ...(options.signal ? { signal: options.signal } : {}),
    ...(options.onEvent ? { onEvent: options.onEvent } : {}),
  });
  return {
    facts: buildFacts(sources.files, result, options.scannedWith),
    report: scanReport(result, sources.skipped),
  };
};
