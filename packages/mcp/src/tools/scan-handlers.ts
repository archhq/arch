import type { RejectedEdge, ReportEdgesInput, ReportOutcome } from "@arch/schema";
import type { ToolReply } from "./define-tool.ts";
import type { ToolHandlers } from "./registry.ts";

const describeRejection = (edge: RejectedEdge): string =>
  edge.line > 0
    ? `- ${edge.file}:${edge.line} → ${edge.to}: ${edge.reason}`
    : `- ${edge.file}: ${edge.reason}`;

export const formatReportReply = (outcome: ReportOutcome): ToolReply => {
  const recorded = `Recorded ${outcome.acceptedFiles.length} file(s) with ${outcome.acceptedEdges} edge(s).`;
  if (outcome.rejected.length === 0) return { text: recorded };
  return {
    text: `${recorded}\nRejected ${outcome.rejected.length}; fix these and report those files again:\n${outcome.rejected.map(describeRejection).join("\n")}`,
  };
};

export const createScanHandlers = (
  onReport: (input: ReportEdgesInput) => ReportOutcome,
): Pick<ToolHandlers, "report_edges"> => ({
  report_edges: async (input) => formatReportReply(onReport(input)),
});
