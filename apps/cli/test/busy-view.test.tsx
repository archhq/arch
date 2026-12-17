import { render } from "ink-testing-library";
import { describe, expect, it, vi } from "vitest";
import { busyRows } from "@/features/home/lib/busy-rows.ts";
import { createBusyStore } from "@/features/home/model/busy-state.ts";
import { BusyView } from "@/views/busy/busy-view.tsx";
import { until } from "./until.ts";

describe("busyRows", () => {
  it("shows what is running, for how long, and the latest activity", () => {
    const state = { title: "Planning 3 operations", activity: "check_rules", startedAt: 1000 };

    expect(busyRows(state, 0, 66_000, 80).map((row) => row.text)).toEqual([
      "⠋ Planning 3 operations · 1m05s",
      "  check_rules",
    ]);
    expect(busyRows({ ...state, activity: "" }, 1, 1500, 80).map((row) => row.text)).toEqual([
      "⠙ Planning 3 operations · 500ms",
    ]);
  });

  it("truncates to the width", () => {
    const state = { title: "x".repeat(100), activity: "", startedAt: 0 };

    expect(busyRows(state, 0, 0, 20)[0]!.text).toHaveLength(20);
  });
});

describe("BusyView", () => {
  it("shows the activity as it arrives and cancels on esc", async () => {
    const store = createBusyStore("Editing the spec with agent", 0);
    const onCancel = vi.fn<() => void>();
    const view = render(<BusyView store={store} now={() => 2000} onCancel={onCancel} />);
    await until(view.lastFrame, "esc cancel");

    store.dispatch({ type: "activity", text: "get_facts" });
    const frame = await until(view.lastFrame, "get_facts");
    view.stdin.write("\u001b");

    expect(frame).toContain("Editing the spec with agent · 2.0s");
    await vi.waitFor(() => expect(onCancel).toHaveBeenCalled());
    view.unmount();
  });
});
