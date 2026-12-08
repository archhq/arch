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
const known = new Set(["a.ts", "b.ts", "c.ts", "d.ts"]);

const batchOf = (id: number, ...paths: string[]): ScanBatch => ({
  id,
  group: `g${id}`,
  files: paths.map((path) => sourceFile(path)),
});

const edgeOf = (path: string, to: string) => ({
  line: 1,
  kind: "import" as const,
  to,
  symbols: [],
  text: `// ${path}`,
});

const reportingAgent =
  (files: (request: BatchRequest) => ReportedFile[]): RunBatch =>
  async (request) => {
    request.onReport({ files: files(request) });
    return { ok: true, usage };
  };

const scan = (batches: ScanBatch[], runBatch: RunBatch, extra: object = {}) =>
  runScan({ batches, knownFiles: known, concurrency: 1, runBatch, ...extra });

describe("runScan", () => {
  it("collects the edges every batch reports and sums the tokens", async () => {
    const events: ScanEvent[] = [];
    const agent = reportingAgent((request) =>
      request.batch.files.map((file) => ({
        path: file.path,
        edges: [edgeOf(file.path, "external:x")],
      })),
    );

    const result = await scan([batchOf(1, "a.ts", "b.ts"), batchOf(2, "c.ts")], agent, {
      concurrency: 2,
      onEvent: (event: ScanEvent) => events.push(event),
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

    await scan(
      Array.from({ length: 9 }, (_, index) => batchOf(index + 1, `f${index}.ts`)),
      agent,
      { concurrency: 3 },
    );

    expect(peak).toBe(3);
  });

  it("merges repeated reports of a file without duplicating edges", async () => {
    const agent: RunBatch = async (request) => {
      request.onReport({ files: [{ path: "a.ts", edges: [edgeOf("a.ts", "b.ts")] }] });
      request.onReport({
        files: [{ path: "a.ts", edges: [edgeOf("a.ts", "b.ts"), edgeOf("a.ts", "c.ts")] }],
      });
      return { ok: true, usage };
    };

    const result = await scan([batchOf(1, "a.ts")], agent);

    expect(result.edges.map((edge) => edge.to)).toEqual(["b.ts", "c.ts"]);
  });

  it("rejects a report for a file outside the batch", async () => {
    const replies: unknown[] = [];
    const agent: RunBatch = async (request) => {
      replies.push(
        request.onReport({
          files: [
            { path: "other.ts", edges: [] },
            { path: "a.ts", edges: [] },
          ],
        }),
      );
      return { ok: true, usage };
    };

    const result = await scan([batchOf(1, "a.ts")], agent);

    expect(replies[0]).toEqual({
      acceptedFiles: ["a.ts"],
      acceptedEdges: 0,
      rejected: [{ file: "other.ts", line: 0, to: "", reason: "this file is not in your batch" }],
    });
    expect(result.scanned).toEqual(["a.ts"]);
  });

  it("drops a fabricated edge, tells the agent why and lists it in the result", async () => {
    const replies: unknown[] = [];
    const fabricated = { ...edgeOf("a.ts", "b.ts"), text: "import { secret } from './b';" };
    const agent: RunBatch = async (request) => {
      replies.push(
        request.onReport({
          files: [{ path: "a.ts", edges: [edgeOf("a.ts", "c.ts"), fabricated] }],
        }),
      );
      return { ok: true, usage };
    };

    const result = await scan([batchOf(1, "a.ts")], agent);

    const dropped = {
      file: "a.ts",
      line: 1,
      to: "b.ts",
      reason: "line 1 reads `// a.ts`, not the text you sent",
    };
    expect(replies[0]).toEqual({ acceptedFiles: ["a.ts"], acceptedEdges: 1, rejected: [dropped] });
    expect(result.edges.map((edge) => edge.to)).toEqual(["c.ts"]);
    expect(result.rejected).toEqual([dropped]);
    expect(result.scanned).toEqual(["a.ts"]);
  });

  it("asks once more for a file with rejected edges, and keeps the fix", async () => {
    const prompts: string[] = [];
    const agent: RunBatch = async (request) => {
      prompts.push(request.prompt);
      const edge =
        prompts.length === 1 ? { ...edgeOf("a.ts", "b.ts"), line: 9 } : edgeOf("a.ts", "b.ts");
      request.onReport({ files: [{ path: "a.ts", edges: [edge] }] });
      return { ok: true, usage };
    };

    const result = await scan([batchOf(1, "a.ts", "b.ts")], agent);

    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain("This is a second and last try for these files.");
    expect(prompts[1]).toContain("You did not report: b.ts.");
    expect(prompts[1]).toContain("- a.ts:9 → b.ts: line 9 is past the end of the file (2 lines)");
    expect(result.edges.map((edge) => [edge.from, edge.line])).toEqual([["a.ts", 1]]);
    expect(result.failed).toEqual([{ path: "b.ts", reason: "the agent did not report it" }]);
  });

  it("retries a file at most once", async () => {
    let runs = 0;
    const agent: RunBatch = async (request) => {
      runs++;
      request.onReport({
        files: [{ path: "a.ts", edges: [{ ...edgeOf("a.ts", "b.ts"), text: "nope" }] }],
      });
      return { ok: true, usage };
    };

    const result = await scan([batchOf(1, "a.ts")], agent);

    expect(runs).toBe(2);
    expect(result.rejected).toHaveLength(1);
    expect(result.scanned).toEqual(["a.ts"]);
  });

  it("marks the files of a failed batch as failed after its retry", async () => {
    let runs = 0;
    const agent: RunBatch = async () => {
      runs++;
      return { ok: false, error: "boom", usage };
    };

    const result = await scan([batchOf(1, "a.ts")], agent);

    expect(runs).toBe(2);
    expect(result.failed).toEqual([{ path: "a.ts", reason: "boom" }]);
  });

  it("names a failure without an error message", async () => {
    const result = await scan([batchOf(1, "a.ts")], async () => ({ ok: false, usage }));

    expect(result.failed).toEqual([{ path: "a.ts", reason: "the agent failed" }]);
  });

  it("forwards agent progress and stops starting batches once cancelled", async () => {
    const controller = new AbortController();
    const events: ScanEvent[] = [];
    const agent: RunBatch = async (_request, onProgress) => {
      onProgress("reading");
      controller.abort();
      return { ok: false, error: "aborted", usage };
    };

    const result = await scan([batchOf(1, "a.ts"), batchOf(2, "b.ts")], agent, {
      signal: controller.signal,
      onEvent: (event: ScanEvent) => events.push(event),
    });

    expect(events).toContainEqual({ type: "agent", batch: 1, text: "reading" });
    expect(events.filter((event) => event.type === "batch-start")).toHaveLength(1);
    expect(result.failed).toEqual([
      { path: "a.ts", reason: "aborted" },
      { path: "b.ts", reason: "cancelled" },
    ]);
  });
});
