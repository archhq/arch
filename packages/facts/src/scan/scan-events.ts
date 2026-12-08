import type { TokenUsage } from "@arch/schema";

export type ScanEvent =
  | { type: "scan-start"; files: number; batches: number }
  | { type: "batch-start"; batch: number; group: string; files: number; attempt: number }
  | { type: "batch-done"; batch: number; group: string; edges: number; failed: number }
  | { type: "agent"; batch: number; text: string }
  | { type: "tokens"; usage: TokenUsage }
  | { type: "scan-done" };
