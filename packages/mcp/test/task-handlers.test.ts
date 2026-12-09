import { describe, expect, it } from "vitest";
import { TASK_REPORTED, createTaskHandlers } from "../src/index.ts";

describe("createTaskHandlers", () => {
  it("hands the report to arch and says what happens next", async () => {
    const reports: string[] = [];
    const handlers = createTaskHandlers((report) => void reports.push(report.summary));

    expect(await handlers.report_task_done!({ summary: "lobby uses TableStore" })).toEqual({
      text: TASK_REPORTED,
    });
    expect(reports).toEqual(["lobby uses TableStore"]);
  });

  it("lets the caller answer instead", async () => {
    const handlers = createTaskHandlers(() => ({ text: "not now", isError: true }));

    expect(await handlers.report_task_done!({ summary: "x" })).toEqual({
      text: "not now",
      isError: true,
    });
  });
});
