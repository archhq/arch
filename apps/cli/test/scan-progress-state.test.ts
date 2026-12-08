import { describe, expect, it } from "vitest";
import {
  createScanProgressStore,
  initialScanProgress,
  reduceScanProgress,
} from "@/features/scan/model/scan-progress-state.ts";
import { scanProgressRows } from "@/features/scan/lib/scan-progress-rows.ts";
import { formatScanLine } from "@/features/scan/lib/format-scan-line.ts";

const usage = { inputTokens: 12_000, outputTokens: 500, cachedInputTokens: 0 };

const started = () =>
  [
    { type: "scan-start", files: 30, batches: 2 },
    { type: "batch-start", batch: 1, group: "lobby", files: 20, attempt: 1 },
    { type: "batch-start", batch: 2, group: "poker", files: 10, attempt: 1 },
    { type: "agent", batch: 2, text: "report_edges" },
  ] as const;

describe("scan progress", () => {
  it("tracks running batches, finished files, edges and tokens", () => {
    const state = [
      ...started(),
      { type: "batch-done", batch: 1, group: "lobby", edges: 33, failed: 2 } as const,
      { type: "tokens", usage } as const,
    ].reduce(reduceScanProgress, initialScanProgress());

    expect(state).toMatchObject({
      files: 30,
      batches: 2,
      batchesDone: 1,
      filesDone: 20,
      edges: 33,
      failed: 2,
      usage,
    });
    expect(state.running).toEqual([
      { batch: 2, group: "poker", files: 10, attempt: 1, activity: "report_edges" },
    ]);
  });

  it("renders a summary, a bar, the running batches and failures as rows", () => {
    const state = [
      ...started(),
      { type: "batch-start", batch: 1, group: "lobby", files: 20, attempt: 2 } as const,
      { type: "batch-done", batch: 9, group: "x", edges: 0, failed: 1 } as const,
    ].reduce(reduceScanProgress, initialScanProgress());

    const rows = scanProgressRows(state, 80).map((row) => row.text);

    expect(rows[0]).toBe("arch scan · 1/2 batches · 0/30 files · 0 edges · 0 tokens");
    expect(rows[1]).toMatch(/^░+ 0%$/);
    expect(rows.slice(2)).toEqual([
      "● #1 lobby (20 files · retry)",
      "● #2 poker (10 files) · report_edges",
      "✗ 1 files failed",
    ]);
    expect(scanProgressRows(state, 20)[0]?.text).toHaveLength(20);
  });

  it("clears the running batches when the scan is done and notifies listeners", () => {
    const store = createScanProgressStore();
    let notified = 0;
    const unsubscribe = store.subscribe(() => notified++);

    for (const event of started()) store.dispatch(event);
    store.dispatch({ type: "scan-done" });
    unsubscribe();
    store.dispatch({ type: "scan-done" });

    expect(store.getState()).toMatchObject({ isDone: true, running: [] });
    expect(notified).toBe(5);
  });

  it("prints plain lines for batches when there is no terminal", () => {
    expect(formatScanLine({ type: "scan-start", files: 1, batches: 1 })).toBe(
      "Scanning 1 file in 1 batch",
    );
    expect(
      formatScanLine({ type: "batch-start", batch: 1, group: "g", files: 1, attempt: 1 }),
    ).toBeUndefined();
    expect(
      formatScanLine({ type: "batch-start", batch: 1, group: "g", files: 1, attempt: 2 }),
    ).toBe("  retry #1 g");
    expect(formatScanLine({ type: "batch-done", batch: 1, group: "g", edges: 2, failed: 1 })).toBe(
      "  #1 g: 2 edges, 1 failed",
    );
    expect(formatScanLine({ type: "tokens", usage })).toBeUndefined();
  });
});
