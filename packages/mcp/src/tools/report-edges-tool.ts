import { ReportEdgesInput } from "@arch/schema";
import { defineTool } from "./define-tool.ts";

export const reportEdgesTool = defineTool({
  name: "report_edges",
  description:
    "Report the dependencies (edges) of the files you were asked to scan. Send every file, with an empty edges list when it has none. Each edge needs the line, its kind, its target (a repository path or external:<name>) and the exact text of that line. Edges that do not match the file are returned to you with the reason; fix them and report that file again.",
  input: ReportEdgesInput,
  isReadOnly: false,
});
