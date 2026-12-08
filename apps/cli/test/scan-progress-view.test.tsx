import { render } from "ink-testing-library";
import { describe, expect, it } from "vitest";
import { createScanProgressStore } from "@/features/scan/model/scan-progress-state.ts";
import { ScanProgressView } from "@/views/scan/scan-progress-view.tsx";
import { until } from "./until.ts";

describe("ScanProgressView", () => {
  it("shows the progress of a scan as its events arrive", async () => {
    const store = createScanProgressStore();
    const view = render(<ScanProgressView store={store} />);

    store.dispatch({ type: "scan-start", files: 150, batches: 10 });
    store.dispatch({ type: "batch-start", batch: 3, group: "lobby", files: 20, attempt: 1 });
    store.dispatch({ type: "agent", batch: 3, text: "report_edges" });
    const running = await until(view.lastFrame, "#3 lobby");

    expect(running).toContain("0/10 batches · 0/150 files");
    expect(running).toContain("● #3 lobby (20 files) · report_edges");

    store.dispatch({ type: "batch-done", batch: 3, group: "lobby", edges: 20, failed: 0 });
    const done = await until(view.lastFrame, "1/10 batches");

    expect(done).toContain("20/150 files · 20 edges");
    expect(done).not.toContain("#3 lobby");
    view.unmount();
  });
});
