import { describe, expect, it } from "vitest";
import { SCAN_SYSTEM_PROMPT, buildScanPrompt } from "../src/index.ts";
import { sourceFile } from "./source-file.ts";

describe("buildScanPrompt", () => {
  it("lists the files and shows their content with line numbers", () => {
    const batch = {
      id: 1,
      group: "lobby",
      files: [sourceFile("src/a.ts", "import x from './b';\nx();")],
    };

    const prompt = buildScanPrompt(batch);

    expect(prompt).toContain("these 1 files (group: lobby):\n- src/a.ts\n");
    expect(prompt).toContain(
      "<file path=\"src/a.ts\">\n    1| import x from './b';\n    2| x();\n</file>",
    );
    expect(prompt).not.toContain("Earlier");
  });

  it("adds notes for a retry", () => {
    const batch = { id: 1, group: "g", files: [sourceFile("a.ts")] };

    expect(buildScanPrompt(batch, ["Earlier you sent a bad edge."])).toContain(
      "\nEarlier you sent a bad edge.\n",
    );
  });

  it("tells the agent to report through report_edges with exact text", () => {
    expect(SCAN_SYSTEM_PROMPT).toContain("report_edges");
    expect(SCAN_SYSTEM_PROMPT).toContain("external:<name>");
  });
});
