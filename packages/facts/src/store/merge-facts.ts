import { FACTS_VERSION, type Facts } from "@arch/schema";
import type { SourceFile } from "../files/read-source-files.ts";
import type { ScanResult } from "../scan/run-scan.ts";

export type ScannedWith = NonNullable<Facts["scannedWith"]>;

export const filesToScan = (
  sources: readonly SourceFile[],
  previous: Facts | undefined,
  isFullScan: boolean,
): SourceFile[] =>
  isFullScan || previous === undefined
    ? [...sources]
    : sources.filter((file) => previous.files[file.path]?.hash !== file.hash);

export type MergeInput = {
  previous: Facts | undefined;
  sources: readonly SourceFile[];
  result: ScanResult;
  scannedWith: ScannedWith;
};

const keptFromPrevious = (input: MergeInput): Set<string> => {
  const scanned = new Set(input.result.scanned);
  const previousFiles = input.previous?.files ?? {};
  return new Set(
    input.sources
      .map((file) => file.path)
      .filter((path) => !scanned.has(path) && path in previousFiles),
  );
};

export const mergeFacts = (input: MergeInput): Facts => {
  const kept = keptFromPrevious(input);
  const hashes = new Map(input.sources.map((file) => [file.path, file.hash]));
  const previous = input.previous;
  const files = Object.fromEntries([
    ...[...kept].map((path) => [path, previous!.files[path]!] as const),
    ...input.result.scanned.map((path) => [path, { hash: hashes.get(path)! }] as const),
  ]);
  const edges = [
    ...(previous?.edges ?? []).filter((edge) => kept.has(edge.from)),
    ...input.result.edges,
  ];
  const hasScanned = input.result.scanned.length > 0;
  const scannedWith = hasScanned ? input.scannedWith : (previous?.scannedWith ?? input.scannedWith);
  return { version: FACTS_VERSION, scannedWith, files, edges };
};
