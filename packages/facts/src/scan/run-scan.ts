import {
  type FactEdge,
  type RejectedEdge,
  type ReportEdgesInput,
  type ReportOutcome,
  type TokenUsage,
  addUsage,
  emptyUsage,
} from "@arch/schema";
import { type BatchCollector, createBatchCollector } from "./batch-collector.ts";
import type { ScanBatch } from "./plan-batches.ts";
import type { ScanEvent } from "./scan-events.ts";
import { SCAN_SYSTEM_PROMPT, buildScanPrompt } from "./scan-prompt.ts";

export const MAX_ATTEMPTS_PER_FILE = 2;
const CANCELLED = "cancelled";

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
  knownFiles: ReadonlySet<string>;
  concurrency: number;
  runBatch: RunBatch;
  signal?: AbortSignal;
  onEvent?: (event: ScanEvent) => void;
};

const needsRetry = (collector: BatchCollector, path: string): boolean =>
  !collector.reported.has(path) || (collector.latestRejections.get(path)?.length ?? 0) > 0;

const describeRejection = (edge: RejectedEdge): string =>
  `- ${edge.file}:${edge.line} → ${edge.to}: ${edge.reason}`;

export const retryNotes = (collector: BatchCollector, batch: ScanBatch): string[] => {
  const rejections = batch.files.flatMap((file) => collector.latestRejections.get(file.path) ?? []);
  const missing = batch.files.filter((file) => !collector.reported.has(file.path));
  return [
    "This is a second and last try for these files.",
    ...(missing.length > 0
      ? [`You did not report: ${missing.map((file) => file.path).join(", ")}.`]
      : []),
    ...(rejections.length > 0
      ? [
          "arch rejected these edges; send only edges whose text matches the line:",
          ...rejections.map(describeRejection),
        ]
      : []),
  ];
};

const scanFailure = (run: BatchRun): string =>
  run.ok ? "the agent did not report it" : (run.error ?? "the agent failed");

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
  onEvent?.({
    type: "scan-start",
    files: batches.reduce((total, batch) => total + batch.files.length, 0),
    batches: batches.length,
  });

  const attempt = async (
    batch: ScanBatch,
    collector: BatchCollector,
    number: number,
    notes: string[],
  ) => {
    onEvent?.({
      type: "batch-start",
      batch: batch.id,
      group: batch.group,
      files: batch.files.length,
      attempt: number,
    });
    const request = {
      batch,
      systemPrompt: SCAN_SYSTEM_PROMPT,
      prompt: buildScanPrompt(batch, notes),
      onReport: collector.onReport,
    };
    const run = await runBatch(
      request,
      (text) => onEvent?.({ type: "agent", batch: batch.id, text }),
      signal,
    );
    result.usage = addUsage(result.usage, run.usage);
    onEvent?.({ type: "tokens", usage: result.usage });
    return run;
  };

  const scanBatch = async (batch: ScanBatch): Promise<void> => {
    const collector = createBatchCollector(batch, options.knownFiles);
    let run = await attempt(batch, collector, 1, []);
    const retry = {
      ...batch,
      files: batch.files.filter((file) => needsRetry(collector, file.path)),
    };
    if (retry.files.length > 0 && !signal.aborted) {
      run = await attempt(retry, collector, MAX_ATTEMPTS_PER_FILE, retryNotes(collector, retry));
    }
    const failedBefore = result.failed.length;
    let edges = 0;
    for (const file of batch.files) {
      const reported = collector.reported.get(file.path);
      if (reported === undefined) {
        result.failed.push({ path: file.path, reason: scanFailure(run) });
        continue;
      }
      result.scanned.push(file.path);
      result.edges.push(...reported);
      edges += reported.length;
    }
    result.rejected.push(...collector.allRejected());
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
      if (signal.aborted)
        result.failed.push(...batch.files.map((file) => ({ path: file.path, reason: CANCELLED })));
      else await scanBatch(batch);
    }
  };
  const workers = Math.max(1, Math.min(options.concurrency, batches.length));
  await Promise.all(Array.from({ length: workers }, worker));
  onEvent?.({ type: "scan-done" });
  return result;
};
