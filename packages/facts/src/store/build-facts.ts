import { FACTS_VERSION, type Facts } from "@arch/schema";
import type { SourceFile } from "../files/read-source-files.ts";
import type { ScanResult } from "../scan/run-scan.ts";

export type ScannedWith = NonNullable<Facts["scannedWith"]>;

export const buildFacts = (
  sources: readonly SourceFile[],
  result: ScanResult,
  scannedWith: ScannedWith,
): Facts => {
  const scanned = new Set(result.scanned);
  const files = Object.fromEntries(
    sources
      .filter((file) => scanned.has(file.path))
      .map((file) => [file.path, { hash: file.hash }]),
  );
  return { version: FACTS_VERSION, scannedWith, files, edges: result.edges };
};
