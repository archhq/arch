import type { ReportedFile } from "@arch/schema";
import { describe, expect, it } from "vitest";
import {
  type BatchRequest,
  type RunBatch,
  type ScanBatch,
  type ScanEvent,
  runScan,
} from "../src/index.ts";
import { sourceFile } from "./source-file.ts";

const usage = { inputTokens: 10, outputTokens: 2, cachedInputTokens: 0 };

const batchOf = (id: number, ...paths: string[]): ScanBatch => ({
  id,
  group: `g${id}`,
  files: paths.map((path) => sourceFile(path)),
});

const importEdge = (to: string) => ({
  line: 1,
  kind: "import" as const,
  to,
  symbols: [],
  text: `// x`,
});

const reportingAgent =
  (files: (request: BatchRequest) => ReportedFile[]): RunBatch =>
  async (request) => {
    request.onReport({ files: files(request) });
    return { ok: true, usage };
  };

describe("runScan", () => {
  it("collects the edges every batch reports and sums the tokens", async () => {
    const events: ScanEvent[] = [];
    const agent = reportingAgent((request) =>
      request.batch.files.map((file) => ({ path: file.path, edges: [importEdge("external:x")] })),
    );

    const result = await runScan({
      batches: [batchOf(1, "a.ts", "b.ts"), batchOf(2, "c.ts")],
      concurrency: 2,
      runBatch: agent,
      onEvent: (event) => events.push(event),
    });

    expect(result.scanned.sort()).toEqual(["a.ts", "b.ts", "c.ts"]);
    expect(result.edges.map((edge) => edge.from).sort()).toEqual(["a.ts", "b.ts", "c.ts"]);
    expect(result.usage).toEqual({ inputTokens: 20, outputTokens: 4, cachedInputTokens: 0 });
    expect(events[0]).toEqual({ type: "scan-start", files: 3, batches: 2 });
    expect(events.at(-1)).toEqual({ type: "scan-done" });
    expect(events.filter((event) => event.type === "batch-done")).toHaveLength(2);
  });

  it("never runs more batches at once than the concurrency allows", async () => {
    let running = 0;
    let peak = 0;
    const agent: RunBatch = async (request) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      request.onReport({
        files: request.batch.files.map((file) => ({ path: file.path, edges: [] })),
      });
      running--;
      return { ok: true, usage };
    };

    await runScan({
      batches: Array.from({ length: 9 }, (_, index) => batchOf(index + 1, `f${index}.ts`)),
      concurrency: 3,
      runBatch: agent,
    });

    expect(peak).toBe(3);
  });

  it("merges repeated reports of a file without duplicating edges", async () => {
    const agent: RunBatch = async (request) => {
      request.onReport({ files: [{ path: "a.ts", edges: [importEdge("b.ts")] }] });
      request.onReport({
        files: [{ path: "a.ts", edges: [importEdge("b.ts"), importEdge("c.ts")] }],
      });
      return { ok: true, usage };
    };

    const result = await runScan({
      batches: [batchOf(1, "a.ts")],
      concurrency: 1,
      runBatch: agent,
    });

    expect(result.edges.map((edge) => edge.to)).toEqual(["b.ts", "c.ts"]);
  });

  it("rejects a report for a file outside the batch", async () => {
    let reply: unknown;
    const agent: RunBatch = async (request) => {
      reply = request.onReport({
        files: [
          { path: "other.ts", edges: [] },
          { path: "a.ts", edges: [] },
        ],
      });
      return { ok: true, usage };
    };

    const result = await runScan({
      batches: [batchOf(1, "a.ts")],
      concurrency: 1,
      runBatch: agent,
    });

    expect(reply).toEqual({
      acceptedFiles: ["a.ts"],
      acceptedEdges: 0,
      rejected: [{ file: "other.ts", line: 0, to: "", reason: "this file is not in your batch" }],
    });
    expect(result.scanned).toEqual(["a.ts"]);
  });

  it("marks the files of a failed batch and unreported files as failed", async () => {
    const agent: RunBatch = async (request) => {
      if (request.batch.id === 1) return { ok: false, error: "boom", usage };
      request.onReport({ files: [{ path: "c.ts", edges: [] }] });
      return { ok: true, usage };
    };

    const result = await runScan({
      batches: [batchOf(1, "a.ts"), batchOf(2, "c.ts", "d.ts")],
      concurrency: 1,
      runBatch: agent,
    });

    expect(result.failed).toEqual([
      { path: "a.ts", reason: "boom" },
      { path: "d.ts", reason: "the agent did not report it" },
    ]);
  });

  it("names a failure without an error message", async () => {
    const agent: RunBatch = async () => ({ ok: false, usage });

    const result = await runScan({
      batches: [batchOf(1, "a.ts")],
      concurrency: 1,
      runBatch: agent,
    });

    expect(result.failed).toEqual([{ path: "a.ts", reason: "the agent failed" }]);
  });

  it("forwards agent progress and stops starting batches once cancelled", async () => {
    const controller = new AbortController();
    const events: ScanEvent[] = [];
    const agent: RunBatch = async (request, onProgress) => {
      onProgress("reading");
      controller.abort();
      request.onReport({ files: [{ path: request.batch.files[0]!.path, edges: [] }] });
      return { ok: true, usage };
    };

    const result = await runScan({
      batches: [batchOf(1, "a.ts"), batchOf(2, "b.ts")],
      concurrency: 1,
      runBatch: agent,
      signal: controller.signal,
      onEvent: (event) => events.push(event),
    });

    expect(events).toContainEqual({ type: "agent", batch: 1, text: "reading" });
    expect(result.failed).toEqual([{ path: "b.ts", reason: "cancelled" }]);
  });
});
