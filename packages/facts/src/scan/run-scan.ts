import {
  type FactEdge,
  type RejectedEdge,
  type ReportEdgesInput,
  type ReportOutcome,
  type TokenUsage,
  addUsage,
  emptyUsage,
} from "@arch/schema";
import type { ScanBatch } from "./plan-batches.ts";
import type { ScanEvent } from "./scan-events.ts";
import { SCAN_SYSTEM_PROMPT, buildScanPrompt } from "./scan-prompt.ts";

export type BatchRequest = {
  batch: ScanBatch;
  systemPrompt: string;
  prompt: string;
  onReport: (input: ReportEdgesInput) => ReportOutcome;
};

export type BatchRun = { ok: boolean; error?: string; usage: TokenUsage };

export type RunBatch = (
  request: BatchRequest,
  onProgress: (text: string) => void,
  signal: AbortSignal,
) => Promise<BatchRun>;

export type FailedFile = { path: string; reason: string };

export type ScanResult = {
  edges: FactEdge[];
  scanned: string[];
  failed: FailedFile[];
  rejected: RejectedEdge[];
  usage: TokenUsage;
};

export type ScanOptions = {
  batches: readonly ScanBatch[];
  concurrency: number;
  runBatch: RunBatch;
  signal?: AbortSignal;
  onEvent?: (event: ScanEvent) => void;
};

type BatchCollector = {
  reported: Map<string, FactEdge[]>;
  onReport: (input: ReportEdgesInput) => ReportOutcome;
};

const edgeKey = (edge: FactEdge): string =>
  JSON.stringify([edge.line, edge.kind, edge.to, edge.text]);

const collectorFor = (batch: ScanBatch): BatchCollector => {
  const inBatch = new Set(batch.files.map((file) => file.path));
  const reported = new Map<string, FactEdge[]>();
  const onReport = (input: ReportEdgesInput): ReportOutcome => {
    const outcome: ReportOutcome = { acceptedFiles: [], acceptedEdges: 0, rejected: [] };
    for (const file of input.files) {
      if (!inBatch.has(file.path)) {
        outcome.rejected.push({
          file: file.path,
          line: 0,
          to: "",
          reason: "this file is not in your batch",
        });
        continue;
      }
      const known = new Map((reported.get(file.path) ?? []).map((edge) => [edgeKey(edge), edge]));
      for (const edge of file.edges) {
        const factEdge = { from: file.path, ...edge };
        known.set(edgeKey(factEdge), factEdge);
      }
      reported.set(file.path, [...known.values()]);
      outcome.acceptedFiles.push(file.path);
      outcome.acceptedEdges += file.edges.length;
    }
    return outcome;
  };
  return { reported, onReport };
};

const CANCELLED = "cancelled";

export const runScan = async (options: ScanOptions): Promise<ScanResult> => {
  const { batches, runBatch, onEvent } = options;
  const signal = options.signal ?? new AbortController().signal;
  const result: ScanResult = {
    edges: [],
    scanned: [],
    failed: [],
    rejected: [],
    usage: emptyUsage(),
  };
  const fileCount = batches.reduce((total, batch) => total + batch.files.length, 0);
  onEvent?.({ type: "scan-start", files: fileCount, batches: batches.length });

  const scanBatch = async (batch: ScanBatch): Promise<void> => {
    const collector = collectorFor(batch);
    onEvent?.({
      type: "batch-start",
      batch: batch.id,
      group: batch.group,
      files: batch.files.length,
      attempt: 1,
    });
    const run = await runBatch(
      {
        batch,
        systemPrompt: SCAN_SYSTEM_PROMPT,
        prompt: buildScanPrompt(batch),
        onReport: collector.onReport,
      },
      (text) => onEvent?.({ type: "agent", batch: batch.id, text }),
      signal,
    );
    result.usage = addUsage(result.usage, run.usage);
    onEvent?.({ type: "tokens", usage: result.usage });
    const failedBefore = result.failed.length;
    let edges = 0;
    for (const file of batch.files) {
      const reported = collector.reported.get(file.path);
      if (reported === undefined) {
        result.failed.push({
          path: file.path,
          reason: run.ok ? "the agent did not report it" : (run.error ?? "the agent failed"),
        });
        continue;
      }
      result.scanned.push(file.path);
      result.edges.push(...reported);
      edges += reported.length;
    }
    onEvent?.({
      type: "batch-done",
      batch: batch.id,
      group: batch.group,
      edges,
      failed: result.failed.length - failedBefore,
    });
  };

  const queue = [...batches];
  const worker = async (): Promise<void> => {
    for (let batch = queue.shift(); batch !== undefined; batch = queue.shift()) {
      if (signal.aborted) {
        result.failed.push(...batch.files.map((file) => ({ path: file.path, reason: CANCELLED })));
        continue;
      }
      await scanBatch(batch);
    }
  };
  const workers = Math.max(1, Math.min(options.concurrency, batches.length));
  await Promise.all(Array.from({ length: workers }, worker));
  onEvent?.({ type: "scan-done" });
  return result;
};
