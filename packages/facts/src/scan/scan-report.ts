import type { RejectedEdge, TokenUsage } from "@arch/schema";
import type { SkippedFile } from "../files/read-source-files.ts";
import type { FailedFile, ScanResult } from "./run-scan.ts";

export type ScanReport = {
  scanned: number;
  edges: number;
  failed: FailedFile[];
  rejected: RejectedEdge[];
  skipped: SkippedFile[];
  usage: TokenUsage;
};

export const scanReport = (result: ScanResult, skipped: readonly SkippedFile[]): ScanReport => ({
  scanned: result.scanned.length,
  edges: result.edges.length,
  failed: result.failed,
  rejected: result.rejected,
  skipped: [...skipped],
  usage: result.usage,
});
